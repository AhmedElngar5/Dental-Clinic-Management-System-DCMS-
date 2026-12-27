using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.MedicalRecords;

public sealed record DiagnosisDto(
    int Id,
    byte? ToothNumber,
    string? Surfaces,
    string? Code,
    string Description,
    SeverityLevel Severity,
    DateTime CreatedAtUtc);

public sealed record MedicalRecordAddendumDto(
    int Id,
    int AuthorDoctorId,
    string AuthorDoctorName,
    string AddendumNote,
    DateTime CreatedAtUtc);

public sealed record MedicalRecordDto(
    int Id,
    int PatientId,
    string PatientName,
    int DoctorId,
    string DoctorName,
    int? AppointmentId,
    DateTime VisitDateUtc,
    string ChiefComplaint,
    string? MedicalHistoryUpdate,
    string ExaminationFindings,
    string? ClinicalNotes,
    MedicalRecordStatus Status,
    DateTime? FinalizedAtUtc,
    byte[] RowVersion,
    IReadOnlyList<DiagnosisDto> Diagnoses,
    IReadOnlyList<MedicalRecordAddendumDto> Addenda);

public sealed record DiagnosisInput(
    byte? ToothNumber,
    string? Surfaces,
    string? Code,
    string Description,
    SeverityLevel Severity = SeverityLevel.Moderate);

public sealed record CreateMedicalRecordRequest(
    int PatientId,
    int? AppointmentId,
    DateTime? VisitDateUtc,
    string ChiefComplaint,
    string? MedicalHistoryUpdate,
    string ExaminationFindings,
    string? ClinicalNotes,
    bool FinalizeNow,
    IReadOnlyList<DiagnosisInput> Diagnoses);

public sealed record UpdateMedicalRecordDraftRequest(
    string ChiefComplaint,
    string? MedicalHistoryUpdate,
    string ExaminationFindings,
    string? ClinicalNotes,
    bool FinalizeNow,
    IReadOnlyList<DiagnosisInput> Diagnoses,
    byte[]? RowVersion);

public sealed record CreateAddendumRequest(string AddendumNote);

public sealed class CreateMedicalRecordValidator : AbstractValidator<CreateMedicalRecordRequest>
{
    public CreateMedicalRecordValidator()
    {
        RuleFor(x => x.PatientId).GreaterThan(0);
        RuleFor(x => x.ChiefComplaint).NotEmpty().MaximumLength(500);
        RuleFor(x => x.MedicalHistoryUpdate).MaximumLength(1000);
        RuleFor(x => x.ExaminationFindings).NotEmpty().MaximumLength(2000);
        RuleFor(x => x.ClinicalNotes).MaximumLength(4000);
        RuleFor(x => x.Diagnoses).NotNull();
        RuleForEach(x => x.Diagnoses).ChildRules(d =>
        {
            d.RuleFor(i => i.Description).NotEmpty().MaximumLength(500);
            d.RuleFor(i => i.Code).MaximumLength(30);
            d.RuleFor(i => i.Surfaces).MaximumLength(10);
            d.RuleFor(i => i.Severity).IsInEnum();
        });
    }
}

public sealed class UpdateMedicalRecordDraftValidator : AbstractValidator<UpdateMedicalRecordDraftRequest>
{
    public UpdateMedicalRecordDraftValidator()
    {
        RuleFor(x => x.ChiefComplaint).NotEmpty().MaximumLength(500);
        RuleFor(x => x.MedicalHistoryUpdate).MaximumLength(1000);
        RuleFor(x => x.ExaminationFindings).NotEmpty().MaximumLength(2000);
        RuleFor(x => x.ClinicalNotes).MaximumLength(4000);
        RuleFor(x => x.Diagnoses).NotNull();
        RuleForEach(x => x.Diagnoses).ChildRules(d =>
        {
            d.RuleFor(i => i.Description).NotEmpty().MaximumLength(500);
            d.RuleFor(i => i.Code).MaximumLength(30);
            d.RuleFor(i => i.Surfaces).MaximumLength(10);
            d.RuleFor(i => i.Severity).IsInEnum();
        });
    }
}

public interface IMedicalRecordService
{
    Task<PagedResult<MedicalRecordDto>> ListAsync(PagedQuery query, int? patientId, int? doctorId, CancellationToken ct = default);
    Task<IReadOnlyList<MedicalRecordDto>> GetByPatientAsync(int patientId, CancellationToken ct = default);
    Task<MedicalRecordDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<MedicalRecordDto> CreateAsync(CreateMedicalRecordRequest request, CancellationToken ct = default);
    Task<MedicalRecordDto> UpdateDraftAsync(int id, UpdateMedicalRecordDraftRequest request, CancellationToken ct = default);
    Task<MedicalRecordDto> FinalizeAsync(int id, CancellationToken ct = default);
    Task<MedicalRecordAddendumDto> AddAddendumAsync(int id, CreateAddendumRequest request, CancellationToken ct = default);
}

public class MedicalRecordService : IMedicalRecordService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<CreateMedicalRecordRequest> _createValidator;
    private readonly IValidator<UpdateMedicalRecordDraftRequest> _updateValidator;

    public MedicalRecordService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<CreateMedicalRecordRequest> createValidator,
        IValidator<UpdateMedicalRecordDraftRequest> updateValidator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
    }

    public async Task<PagedResult<MedicalRecordDto>> ListAsync(PagedQuery query, int? patientId, int? doctorId, CancellationToken ct = default)
    {
        if (IsPatientOnly())
        {
            var ownPatientId = RequireOwnPatientId();
            if (patientId.HasValue && patientId.Value != ownPatientId)
                throw new ForbiddenException("Patients may only access their own dental records.");
            patientId = ownPatientId;
        }

        var q = _db.MedicalRecords.AsNoTracking()
            .Include(m => m.Patient)
            .Include(m => m.Doctor)
            .Include(m => m.Diagnoses)
            .Include(m => m.Addenda).ThenInclude(a => a.AuthorDoctor)
            .AsQueryable();

        if (patientId.HasValue) q = q.Where(m => m.PatientId == patientId.Value);
        if (doctorId.HasValue) q = q.Where(m => m.DoctorId == doctorId.Value);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // NOTE: ChiefComplaint is AES-256-GCM encrypted with a random nonce; search unencrypted columns only.
            var s = query.Search.Trim().ToLower();
            q = q.Where(m =>
                (m.Patient.FirstName + " " + m.Patient.LastName).ToLower().Contains(s) ||
                m.Patient.PatientCode.ToLower().Contains(s) ||
                m.Doctor.FullName.ToLower().Contains(s));
        }

        var paged = await q.OrderByDescending(m => m.VisitDateUtc)
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);

        return new PagedResult<MedicalRecordDto>(
            paged.Items.Select(MapDto).ToList(),
            paged.PageNumber,
            paged.PageSize,
            paged.TotalCount,
            paged.TotalPages);
    }

    public async Task<IReadOnlyList<MedicalRecordDto>> GetByPatientAsync(int patientId, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(patientId);
        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        var items = await _db.MedicalRecords.AsNoTracking()
            .Where(m => m.PatientId == patientId)
            .Include(m => m.Patient)
            .Include(m => m.Doctor)
            .Include(m => m.Diagnoses)
            .Include(m => m.Addenda).ThenInclude(a => a.AuthorDoctor)
            .OrderByDescending(m => m.VisitDateUtc)
            .ToListAsync(ct);

        return items.Select(MapDto).ToList();
    }

    public async Task<MedicalRecordDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var item = await _db.MedicalRecords.AsNoTracking()
            .Include(m => m.Patient)
            .Include(m => m.Doctor)
            .Include(m => m.Diagnoses)
            .Include(m => m.Addenda).ThenInclude(a => a.AuthorDoctor)
            .FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new NotFoundException(nameof(MedicalRecord), id);

        EnsurePatientSelfAccess(item.PatientId);
        return MapDto(item);
    }

    private bool IsPatientOnly() =>
        _currentUser.IsInRole(ClinicRoles.Patient) &&
        !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));

    private int RequireOwnPatientId() =>
        _currentUser.PatientId
        ?? throw new ForbiddenException("Your account is not linked to an active patient profile.");

    private void EnsurePatientSelfAccess(int targetPatientId)
    {
        if (IsPatientOnly() && RequireOwnPatientId() != targetPatientId)
            throw new ForbiddenException("Patients may only access their own dental records.");
    }

    public async Task<MedicalRecordDto> CreateAsync(CreateMedicalRecordRequest request, CancellationToken ct = default)
    {
        await _createValidator.EnsureValidAsync(request, ct);
        var doctorId = await RequireActiveDoctorIdAsync(ct);

        if (!await _db.Patients.AnyAsync(p => p.Id == request.PatientId, ct))
            throw new NotFoundException(nameof(Patient), request.PatientId);

        if (request.AppointmentId.HasValue)
        {
            var appt = await _db.Appointments.AsNoTracking()
                .FirstOrDefaultAsync(a => a.Id == request.AppointmentId.Value && a.PatientId == request.PatientId, ct)
                ?? throw new NotFoundException(nameof(Appointment), request.AppointmentId.Value);

            if (appt.DoctorId != doctorId)
                throw new ForbiddenException("Cannot create a medical record linked to another doctor's appointment.");

            if (appt.Status is AppointmentStatus.Cancelled or AppointmentStatus.Rejected or AppointmentStatus.NoShow)
                throw new DomainException($"Cannot create a medical record for an appointment in status '{appt.Status}'.");

            if (await _db.MedicalRecords.AnyAsync(m => m.AppointmentId == request.AppointmentId.Value, ct))
                throw new ConflictException($"Appointment #{request.AppointmentId.Value} already has a medical record.");
        }

        var now = _dateTime.UtcNow;
        var visitUtc = request.VisitDateUtc.HasValue
            ? (request.VisitDateUtc.Value.Kind switch
            {
                DateTimeKind.Utc => request.VisitDateUtc.Value,
                DateTimeKind.Local => request.VisitDateUtc.Value.ToUniversalTime(),
                _ => DateTime.SpecifyKind(request.VisitDateUtc.Value, DateTimeKind.Utc)
            })
            : now;

        var entity = new MedicalRecord
        {
            PatientId = request.PatientId,
            DoctorId = doctorId,
            AppointmentId = request.AppointmentId,
            VisitDateUtc = visitUtc,
            ChiefComplaint = request.ChiefComplaint.Trim(),
            MedicalHistoryUpdate = request.MedicalHistoryUpdate?.Trim(),
            ExaminationFindings = request.ExaminationFindings.Trim(),
            ClinicalNotes = request.ClinicalNotes?.Trim(),
            Status = MedicalRecordStatus.Draft
        };

        foreach (var diag in request.Diagnoses)
            entity.Diagnoses.Add(BuildDiagnosisEntity(diag, now));

        if (request.FinalizeNow)
            entity.FinalizeRecord(now);

        _db.MedicalRecords.Add(entity);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("IX_MedicalRecords_AppointmentId", StringComparison.OrdinalIgnoreCase) == true)
        {
            throw new ConflictException($"Appointment #{request.AppointmentId} already has a medical record.");
        }

        await _audit.LogAsync(
            request.FinalizeNow ? "MedicalRecordFinalized" : "MedicalRecordDraftCreated",
            nameof(MedicalRecord), entity.Id.ToString(), ct: ct);

        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<MedicalRecordDto> UpdateDraftAsync(int id, UpdateMedicalRecordDraftRequest request, CancellationToken ct = default)
    {
        await _updateValidator.EnsureValidAsync(request, ct);

        var doctorId = await RequireActiveDoctorIdAsync(ct);
        var record = await _db.MedicalRecords
            .Include(m => m.Diagnoses)
            .FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new NotFoundException(nameof(MedicalRecord), id);

        if (record.DoctorId != doctorId)
            throw new ForbiddenException("Only the authoring doctor may edit a draft medical record.");

        record.EnsureMutable();

        if (request.RowVersion is { Length: > 0 } && !record.RowVersion.SequenceEqual(request.RowVersion))
            throw new ConflictException("Medical record was modified concurrently. Please refresh.");

        var now = _dateTime.UtcNow;
        record.ChiefComplaint = request.ChiefComplaint.Trim();
        record.MedicalHistoryUpdate = request.MedicalHistoryUpdate?.Trim();
        record.ExaminationFindings = request.ExaminationFindings.Trim();
        record.ClinicalNotes = request.ClinicalNotes?.Trim();

        _db.Diagnoses.RemoveRange(record.Diagnoses);
        foreach (var diag in request.Diagnoses)
            record.Diagnoses.Add(BuildDiagnosisEntity(diag, now));

        if (request.FinalizeNow)
            record.FinalizeRecord(now);

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("Medical record concurrency conflict.");
        }

        await _audit.LogAsync("MedicalRecordUpdated", nameof(MedicalRecord), id.ToString(), ct: ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<MedicalRecordDto> FinalizeAsync(int id, CancellationToken ct = default)
    {
        var doctorId = await RequireActiveDoctorIdAsync(ct);
        var record = await _db.MedicalRecords.FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new NotFoundException(nameof(MedicalRecord), id);

        if (record.DoctorId != doctorId)
            throw new ForbiddenException("Only the authoring doctor may finalize this medical record.");

        record.FinalizeRecord(_dateTime.UtcNow);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("Medical record was modified concurrently. Please refresh and retry.");
        }
        await _audit.LogAsync("MedicalRecordFinalized", nameof(MedicalRecord), id.ToString(), ct: ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<MedicalRecordAddendumDto> AddAddendumAsync(int id, CreateAddendumRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.AddendumNote) || request.AddendumNote.Trim().Length > 2000)
            throw new ValidationAppException("addendumNote", "Addendum text is required and cannot exceed 2000 characters.");

        var doctorId = await RequireActiveDoctorIdAsync(ct);
        var record = await _db.MedicalRecords.FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new NotFoundException(nameof(MedicalRecord), id);

        if (record.Status != MedicalRecordStatus.Finalized)
            throw new DomainException("Addenda are only required on finalized records; edit the Draft directly instead.");

        var addendum = new MedicalRecordAddendum
        {
            MedicalRecordId = id,
            AuthorDoctorId = doctorId,
            AddendumNote = request.AddendumNote.Trim(),
            CreatedAtUtc = _dateTime.UtcNow
        };

        _db.MedicalRecordAddenda.Add(addendum);
        await _db.SaveChangesAsync(ct);

        var doctorName = await _db.Doctors.AsNoTracking()
            .Where(d => d.Id == doctorId)
            .Select(d => d.FullName)
            .FirstAsync(ct);

        await _audit.LogAsync("MedicalRecordAddendumAdded", nameof(MedicalRecordAddendum), addendum.Id.ToString(), ct: ct);
        return new MedicalRecordAddendumDto(addendum.Id, addendum.AuthorDoctorId, doctorName, addendum.AddendumNote, addendum.CreatedAtUtc);
    }

    private async Task<int> RequireActiveDoctorIdAsync(CancellationToken ct)
    {
        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors with an active Doctor profile may perform clinical charting.");

        var isActive = await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct);
        if (!isActive)
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        return doctorId;
    }

    private static Diagnosis BuildDiagnosisEntity(DiagnosisInput input, DateTime now)
    {
        string? normalizedSurfaces = null;
        if (input.ToothNumber.HasValue)
        {
            FdiToothCatalog.GetRequired(input.ToothNumber.Value);
            if (!string.IsNullOrWhiteSpace(input.Surfaces))
            {
                normalizedSurfaces = FdiToothCatalog.ParseSurfaces(input.ToothNumber.Value, input.Surfaces).Normalized;
            }
        }
        else if (!string.IsNullOrWhiteSpace(input.Surfaces))
        {
            throw new ValidationAppException("surfaces", "Tooth surfaces cannot be specified without a valid FDI tooth number.");
        }

        return new Diagnosis
        {
            ToothNumber = input.ToothNumber,
            Surfaces = normalizedSurfaces,
            Code = input.Code?.Trim(),
            Description = input.Description.Trim(),
            Severity = input.Severity,
            CreatedAtUtc = now
        };
    }

    private static MedicalRecordDto MapDto(MedicalRecord m) =>
        new(
            m.Id,
            m.PatientId,
            m.Patient.FullName,
            m.DoctorId,
            m.Doctor.FullName,
            m.AppointmentId,
            m.VisitDateUtc,
            m.ChiefComplaint,
            m.MedicalHistoryUpdate,
            m.ExaminationFindings,
            m.ClinicalNotes,
            m.Status,
            m.FinalizedAtUtc,
            m.RowVersion,
            m.Diagnoses.OrderBy(d => d.Id).Select(d => new DiagnosisDto(
                d.Id, d.ToothNumber, d.Surfaces, d.Code, d.Description, d.Severity, d.CreatedAtUtc)).ToList(),
            m.Addenda.OrderBy(a => a.CreatedAtUtc).Select(a => new MedicalRecordAddendumDto(
                a.Id, a.AuthorDoctorId, a.AuthorDoctor.FullName, a.AddendumNote, a.CreatedAtUtc)).ToList());
}
