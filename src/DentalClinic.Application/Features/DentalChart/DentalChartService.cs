using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.DentalChart;

public sealed record ToothCatalogDto(
    byte ToothNumber,
    byte Quadrant,
    byte PositionInQuadrant,
    DentitionType DentitionType,
    DentalArch Arch,
    string Name,
    bool IsPosterior);

public sealed record ToothConditionDto(
    int Id,
    byte ToothNumber,
    ToothConditionType ConditionType,
    bool SurfaceMesial,
    bool SurfaceDistal,
    bool SurfaceOcclusalIncisal,
    bool SurfaceBuccalFacial,
    bool SurfaceLingualPalatal,
    string? SurfaceCode,
    SeverityLevel? Severity,
    string? Notes,
    int RecordedByDoctorId,
    string RecordedByDoctorName,
    int? MedicalRecordId,
    bool IsCurrent,
    DateTime RecordedAtUtc,
    DateTime? SupersededAtUtc);

public sealed record ToothChartProcedureDto(
    int TreatmentItemId,
    int TreatmentPlanId,
    string ProcedureName,
    string? Surfaces,
    TreatmentItemStatus Status,
    decimal NetPrice,
    DateTime? CompletedAtUtc);

public sealed record ToothChartDiagnosisDto(
    int DiagnosisId,
    int MedicalRecordId,
    string? Surfaces,
    string? Code,
    string Description,
    SeverityLevel Severity,
    DateTime CreatedAtUtc);

public sealed record ToothStateDto(
    ToothCatalogDto Tooth,
    IReadOnlyList<ToothConditionDto> ActiveConditions,
    IReadOnlyList<ToothChartDiagnosisDto> Diagnoses,
    IReadOnlyList<ToothChartProcedureDto> TreatmentItems);

public sealed record PatientDentalChartDto(
    int PatientId,
    string PatientCode,
    string PatientName,
    DateTime? AsOfUtc,
    IReadOnlyList<ToothStateDto> Teeth);

public sealed record ToothHistoryDto(
    int PatientId,
    ToothCatalogDto Tooth,
    IReadOnlyList<ToothConditionDto> ConditionTimeline,
    IReadOnlyList<ToothChartDiagnosisDto> Diagnoses,
    IReadOnlyList<ToothChartProcedureDto> Procedures);

public sealed record RecordToothConditionRequest(
    byte ToothNumber,
    ToothConditionType ConditionType,
    bool SurfaceMesial,
    bool SurfaceDistal,
    bool SurfaceOcclusalIncisal,
    bool SurfaceBuccalFacial,
    bool SurfaceLingualPalatal,
    SeverityLevel? Severity,
    int? MedicalRecordId,
    string? Notes);

public interface IDentalChartService
{
    Task<IReadOnlyList<ToothCatalogDto>> GetCatalogAsync(CancellationToken ct = default);
    Task<PatientDentalChartDto> GetPatientChartAsync(int patientId, DateTime? asOfUtc, CancellationToken ct = default);
    Task<ToothConditionDto> RecordConditionAsync(int patientId, RecordToothConditionRequest request, CancellationToken ct = default);
    Task<ToothHistoryDto> GetToothHistoryAsync(int patientId, byte toothNumber, CancellationToken ct = default);
}

public class DentalChartService : IDentalChartService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;

    public DentalChartService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
    }

    public async Task<IReadOnlyList<ToothCatalogDto>> GetCatalogAsync(CancellationToken ct = default)
    {
        var dbTeeth = await _db.ToothCatalog.AsNoTracking()
            .OrderBy(t => t.ToothNumber)
            .Select(t => new ToothCatalogDto(
                t.ToothNumber, t.Quadrant, t.PositionInQuadrant, t.DentitionType, t.Arch, t.Name, t.IsPosterior))
            .ToListAsync(ct);

        return dbTeeth.Count > 0
            ? dbTeeth
            : FdiToothCatalog.All.Select(t => new ToothCatalogDto(
                t.ToothNumber, t.Quadrant, t.PositionInQuadrant, t.DentitionType, t.Arch, t.Name, t.IsPosterior)).ToList();
    }

    public async Task<PatientDentalChartDto> GetPatientChartAsync(int patientId, DateTime? asOfUtc, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(patientId);
        var patient = await _db.Patients.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == patientId, ct)
            ?? throw new NotFoundException(nameof(Patient), patientId);

        var catalog = await GetCatalogAsync(ct);

        var conditionsQuery = _db.ToothConditions.AsNoTracking()
            .Include(tc => tc.RecordedByDoctor)
            .Where(tc => tc.PatientId == patientId);

        if (asOfUtc.HasValue)
        {
            var point = NormalizeUtc(asOfUtc.Value);
            conditionsQuery = conditionsQuery.Where(tc =>
                tc.RecordedAtUtc <= point &&
                (tc.SupersededAtUtc == null || tc.SupersededAtUtc > point));
        }
        else
        {
            conditionsQuery = conditionsQuery.Where(tc => tc.IsCurrent);
        }

        var conditions = await conditionsQuery
            .OrderByDescending(tc => tc.RecordedAtUtc)
            .ToListAsync(ct);

        var diagnosesQuery = _db.Diagnoses.AsNoTracking()
            .Where(d => d.MedicalRecord.PatientId == patientId && d.ToothNumber != null);
        if (asOfUtc.HasValue)
        {
            var point = NormalizeUtc(asOfUtc.Value);
            diagnosesQuery = diagnosesQuery.Where(d => d.CreatedAtUtc <= point);
        }

        var diagnoses = await diagnosesQuery
            .Select(d => new { Tooth = d.ToothNumber!.Value, Dto = new ToothChartDiagnosisDto(d.Id, d.MedicalRecordId, d.Surfaces, d.Code, d.Description, d.Severity, d.CreatedAtUtc) })
            .ToListAsync(ct);

        var itemsQuery = _db.TreatmentItems.AsNoTracking()
            .Where(ti => ti.TreatmentPlan.PatientId == patientId
                && ti.TreatmentPlan.Status != TreatmentPlanStatus.Cancelled
                && ti.ToothNumber != null
                && ti.Status != TreatmentItemStatus.Cancelled);
        if (asOfUtc.HasValue)
        {
            var point = NormalizeUtc(asOfUtc.Value);
            itemsQuery = itemsQuery.Where(ti => ti.CreatedAtUtc <= point);
        }

        var items = await itemsQuery
            .Select(ti => new { Tooth = ti.ToothNumber!.Value, Dto = new ToothChartProcedureDto(ti.Id, ti.TreatmentPlanId, ti.ProcedureNameSnapshot, ti.Surfaces, ti.Status, Math.Max(0m, ti.UnitPrice - ti.DiscountAmount), ti.CompletedAtUtc) })
            .ToListAsync(ct);

        var condLookup = conditions.ToLookup(c => c.ToothNumber);
        var diagLookup = diagnoses.ToLookup(d => d.Tooth, d => d.Dto);
        var itemLookup = items.ToLookup(i => i.Tooth, i => i.Dto);

        var teethStates = catalog.Select(tooth =>
        {
            var activeConds = condLookup[tooth.ToothNumber]
                .Select(c => MapConditionDto(c, tooth.IsPosterior))
                .ToList();

            return new ToothStateDto(
                tooth,
                activeConds,
                diagLookup[tooth.ToothNumber].ToList(),
                itemLookup[tooth.ToothNumber].ToList());
        }).ToList();

        return new PatientDentalChartDto(patient.Id, patient.PatientCode, patient.FullName, asOfUtc, teethStates);
    }

    public async Task<ToothConditionDto> RecordConditionAsync(int patientId, RecordToothConditionRequest request, CancellationToken ct = default)
    {
        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors may chart tooth conditions.");

        if (!await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct))
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        if (!Enum.IsDefined(request.ConditionType))
            throw new ValidationAppException("conditionType", "Invalid tooth condition type.");

        if (request.Severity.HasValue && !Enum.IsDefined(request.Severity.Value))
            throw new ValidationAppException("severity", "Invalid severity level.");

        if (request.Notes is { Length: > 500 })
            throw new ValidationAppException("notes", "Condition notes cannot exceed 500 characters.");

        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        var toothDef = FdiToothCatalog.GetRequired(request.ToothNumber);

        // Validate surface usage: whole-tooth conditions can have no surfaces; posterior vs anterior surface rules apply cleanly
        _ = FdiToothCatalog.NormalizeAndValidateSurfaces(
            request.ToothNumber,
            request.SurfaceMesial,
            request.SurfaceDistal,
            request.SurfaceOcclusalIncisal,
            request.SurfaceBuccalFacial,
            request.SurfaceLingualPalatal);

        if (request.MedicalRecordId.HasValue)
        {
            var validRecord = await _db.MedicalRecords.AnyAsync(m => m.Id == request.MedicalRecordId.Value && m.PatientId == patientId, ct);
            if (!validRecord)
                throw new NotFoundException(nameof(MedicalRecord), request.MedicalRecordId.Value);
        }

        var now = _dateTime.UtcNow;

        var savedId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            // Serialize concurrent charting on the same patient tooth so IsCurrent=1 supersession chains stay linear
            await _db.AcquireNamedLockAsync($"DCMS_ToothChart_{patientId}_{request.ToothNumber}", innerCt);

            var next = new ToothCondition
            {
                PatientId = patientId,
                ToothNumber = request.ToothNumber,
                MedicalRecordId = request.MedicalRecordId,
                RecordedByDoctorId = doctorId,
                ConditionType = request.ConditionType,
                SurfaceMesial = request.SurfaceMesial,
                SurfaceDistal = request.SurfaceDistal,
                SurfaceOcclusalIncisal = request.SurfaceOcclusalIncisal,
                SurfaceBuccalFacial = request.SurfaceBuccalFacial,
                SurfaceLingualPalatal = request.SurfaceLingualPalatal,
                Severity = request.Severity,
                Notes = request.Notes?.Trim(),
                IsCurrent = true,
                RecordedAtUtc = now
            };

            var activeOnTooth = await _db.ToothConditions
                .Where(tc => tc.PatientId == patientId && tc.ToothNumber == request.ToothNumber && tc.IsCurrent)
                .ToListAsync(innerCt);

            // Prevent a surface-specific defect (e.g., Caries on M) from silently superseding whole-tooth Missing/Extracted
            bool isCurrentlyMissing = activeOnTooth.Any(old =>
                old.ConditionType is ToothConditionType.Missing or ToothConditionType.Extracted);
            if (isCurrentlyMissing && next.HasAnySurface &&
                next.ConditionType is not (ToothConditionType.Implant or ToothConditionType.Bridge or ToothConditionType.Crown or ToothConditionType.Healthy))
            {
                throw new DomainException($"Tooth #{request.ToothNumber} is currently marked Missing/Extracted. Record a whole-tooth correction (e.g., Healthy, Implant, or Bridge) before charting surface conditions.");
            }

            _db.ToothConditions.Add(next);
            await _db.SaveChangesAsync(innerCt);

            foreach (var old in activeOnTooth)
            {
                if (next.SurfacesOverlap(old) || !old.HasAnySurface || !next.HasAnySurface)
                {
                    old.Supersede(next.Id, now);
                }
            }

            await _db.SaveChangesAsync(innerCt);
            return next.Id;
        }, ct);

        await _audit.LogAsync("ToothConditionRecorded", nameof(ToothCondition), savedId.ToString(), null, new { patientId, request.ToothNumber, request.ConditionType }, ct: ct);

        var saved = await _db.ToothConditions.AsNoTracking()
            .Include(tc => tc.RecordedByDoctor)
            .FirstAsync(tc => tc.Id == savedId, ct);

        return MapConditionDto(saved, toothDef.IsPosterior);
    }

    public async Task<ToothHistoryDto> GetToothHistoryAsync(int patientId, byte toothNumber, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(patientId);
        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        var def = FdiToothCatalog.GetRequired(toothNumber);
        var toothDto = new ToothCatalogDto(def.ToothNumber, def.Quadrant, def.PositionInQuadrant, def.DentitionType, def.Arch, def.Name, def.IsPosterior);

        var conditions = await _db.ToothConditions.AsNoTracking()
            .Include(tc => tc.RecordedByDoctor)
            .Where(tc => tc.PatientId == patientId && tc.ToothNumber == toothNumber)
            .OrderByDescending(tc => tc.RecordedAtUtc)
            .ToListAsync(ct);

        var diagnoses = await _db.Diagnoses.AsNoTracking()
            .Where(d => d.MedicalRecord.PatientId == patientId && d.ToothNumber == toothNumber)
            .OrderByDescending(d => d.CreatedAtUtc)
            .Select(d => new ToothChartDiagnosisDto(d.Id, d.MedicalRecordId, d.Surfaces, d.Code, d.Description, d.Severity, d.CreatedAtUtc))
            .ToListAsync(ct);

        var procedures = await _db.TreatmentItems.AsNoTracking()
            .Where(ti => ti.TreatmentPlan.PatientId == patientId && ti.ToothNumber == toothNumber)
            .OrderByDescending(ti => ti.CreatedAtUtc)
            .Select(ti => new ToothChartProcedureDto(ti.Id, ti.TreatmentPlanId, ti.ProcedureNameSnapshot, ti.Surfaces, ti.Status, Math.Max(0m, ti.UnitPrice - ti.DiscountAmount), ti.CompletedAtUtc))
            .ToListAsync(ct);

        return new ToothHistoryDto(
            patientId,
            toothDto,
            conditions.Select(c => MapConditionDto(c, def.IsPosterior)).ToList(),
            diagnoses,
            procedures);
    }

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private void EnsurePatientSelfAccess(int targetPatientId)
    {
        if (_currentUser.IsInRole(ClinicRoles.Patient) &&
            !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r)) &&
            _currentUser.PatientId != targetPatientId)
        {
            throw new ForbiddenException("Patients may only access their own dental chart.");
        }
    }

    private static ToothConditionDto MapConditionDto(ToothCondition c, bool isPosterior)
    {
        var chars = new List<char>(5);
        if (c.SurfaceMesial) chars.Add('M');
        if (c.SurfaceOcclusalIncisal) chars.Add(isPosterior ? 'O' : 'I');
        if (c.SurfaceDistal) chars.Add('D');
        if (c.SurfaceBuccalFacial) chars.Add('B');
        if (c.SurfaceLingualPalatal) chars.Add('L');

        return new ToothConditionDto(
            c.Id,
            c.ToothNumber,
            c.ConditionType,
            c.SurfaceMesial,
            c.SurfaceDistal,
            c.SurfaceOcclusalIncisal,
            c.SurfaceBuccalFacial,
            c.SurfaceLingualPalatal,
            chars.Count == 0 ? null : new string(chars.ToArray()),
            c.Severity,
            c.Notes,
            c.RecordedByDoctorId,
            c.RecordedByDoctor.FullName,
            c.MedicalRecordId,
            c.IsCurrent,
            c.RecordedAtUtc,
            c.SupersededAtUtc);
    }
}
