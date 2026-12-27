using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Prescriptions;

public sealed record PrescriptionItemDto(
    int Id,
    string MedicationName,
    string Dosage,
    string Frequency,
    int DurationDays,
    string? Quantity,
    string? Instructions);

public sealed record PrescriptionDto(
    int Id,
    string PrescriptionNumber,
    int PatientId,
    string PatientName,
    int DoctorId,
    string DoctorName,
    string DoctorSpecialization,
    int? MedicalRecordId,
    int? AppointmentId,
    DateTime IssuedAtUtc,
    string? Notes,
    IReadOnlyList<PrescriptionItemDto> Items);

public sealed record PrescriptionItemInput(
    string MedicationName,
    string Dosage,
    string Frequency,
    int DurationDays,
    string? Quantity,
    string? Instructions);

public sealed record CreatePrescriptionRequest(
    int PatientId,
    int? MedicalRecordId,
    int? AppointmentId,
    string? Notes,
    IReadOnlyList<PrescriptionItemInput> Items);

public sealed class CreatePrescriptionValidator : AbstractValidator<CreatePrescriptionRequest>
{
    public CreatePrescriptionValidator()
    {
        RuleFor(x => x.PatientId).GreaterThan(0);
        RuleFor(x => x.Notes).MaximumLength(500);
        RuleFor(x => x.Items).NotEmpty().WithMessage("At least one medication item is required.");
        RuleForEach(x => x.Items).ChildRules(i =>
        {
            i.RuleFor(m => m.MedicationName).NotEmpty().MaximumLength(150);
            i.RuleFor(m => m.Dosage).NotEmpty().MaximumLength(80);
            i.RuleFor(m => m.Frequency).NotEmpty().MaximumLength(100);
            i.RuleFor(m => m.DurationDays).GreaterThan(0).LessThanOrEqualTo(365);
            i.RuleFor(m => m.Quantity).MaximumLength(40);
            i.RuleFor(m => m.Instructions).MaximumLength(300);
        });
    }
}

public interface IPrescriptionService
{
    Task<PagedResult<PrescriptionDto>> ListAsync(PagedQuery query, int? patientId, CancellationToken ct = default);
    Task<IReadOnlyList<PrescriptionDto>> GetByPatientAsync(int patientId, CancellationToken ct = default);
    Task<PrescriptionDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<PrescriptionDto> CreateAsync(CreatePrescriptionRequest request, CancellationToken ct = default);
}

public class PrescriptionService : IPrescriptionService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<CreatePrescriptionRequest> _validator;

    public PrescriptionService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<CreatePrescriptionRequest> validator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _validator = validator;
    }

    public async Task<PagedResult<PrescriptionDto>> ListAsync(PagedQuery query, int? patientId, CancellationToken ct = default)
    {
        var q = _db.Prescriptions.AsNoTracking()
            .Include(p => p.Patient)
            .Include(p => p.Doctor)
            .Include(p => p.Items)
            .AsQueryable();

        if (patientId.HasValue) q = q.Where(p => p.PatientId == patientId.Value);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(p =>
                p.PrescriptionNumber.ToLower().Contains(s) ||
                (p.Patient.FirstName + " " + p.Patient.LastName).ToLower().Contains(s) ||
                p.Patient.PatientCode.ToLower().Contains(s) ||
                p.Doctor.FullName.ToLower().Contains(s));
        }

        var ordered = query.SortBy?.ToLowerInvariant() == "number"
            ? (query.SortDescending ? q.OrderByDescending(p => p.PrescriptionNumber) : q.OrderBy(p => p.PrescriptionNumber))
            : (query.SortDescending || string.IsNullOrWhiteSpace(query.SortBy)
                ? q.OrderByDescending(p => p.IssuedAtUtc)
                : q.OrderBy(p => p.IssuedAtUtc));

        var paged = await ordered
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);

        return new PagedResult<PrescriptionDto>(
            paged.Items.Select(MapDto).ToList(),
            paged.PageNumber,
            paged.PageSize,
            paged.TotalCount,
            paged.TotalPages);
    }

    public async Task<IReadOnlyList<PrescriptionDto>> GetByPatientAsync(int patientId, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(patientId);
        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        var items = await _db.Prescriptions.AsNoTracking()
            .Where(p => p.PatientId == patientId)
            .Include(p => p.Patient)
            .Include(p => p.Doctor)
            .Include(p => p.Items)
            .OrderByDescending(p => p.IssuedAtUtc)
            .ToListAsync(ct);

        return items.Select(MapDto).ToList();
    }

    public async Task<PrescriptionDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var p = await _db.Prescriptions.AsNoTracking()
            .Include(x => x.Patient)
            .Include(x => x.Doctor)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new NotFoundException(nameof(Prescription), id);

        EnsurePatientSelfAccess(p.PatientId);
        return MapDto(p);
    }

    private void EnsurePatientSelfAccess(int targetPatientId)
    {
        bool isPatientOnly =
            _currentUser.IsInRole(ClinicRoles.Patient) &&
            !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));
        if (isPatientOnly && _currentUser.PatientId != targetPatientId)
            throw new ForbiddenException("Patients may only view their own prescriptions.");
    }

    public async Task<PrescriptionDto> CreateAsync(CreatePrescriptionRequest request, CancellationToken ct = default)
    {
        await _validator.EnsureValidAsync(request, ct);
        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors may issue prescriptions.");

        if (!await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct))
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        if (!await _db.Patients.AnyAsync(p => p.Id == request.PatientId && p.IsActive, ct))
            throw new NotFoundException("Active Patient", request.PatientId);

        if (request.MedicalRecordId.HasValue)
        {
            var record = await _db.MedicalRecords.AsNoTracking()
                .FirstOrDefaultAsync(m => m.Id == request.MedicalRecordId.Value && m.PatientId == request.PatientId, ct)
                ?? throw new NotFoundException(nameof(MedicalRecord), request.MedicalRecordId.Value);

            if (record.DoctorId != doctorId)
                throw new ForbiddenException("Cannot link a prescription to another doctor's medical record.");
        }

        if (request.AppointmentId.HasValue)
        {
            var appt = await _db.Appointments.AsNoTracking()
                .FirstOrDefaultAsync(a => a.Id == request.AppointmentId.Value && a.PatientId == request.PatientId, ct)
                ?? throw new NotFoundException(nameof(Appointment), request.AppointmentId.Value);

            if (appt.DoctorId != doctorId)
                throw new ForbiddenException("Cannot link a prescription to another doctor's appointment.");
        }

        var now = _dateTime.UtcNow;
        var rx = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_CodeGen_Prescription", innerCt);
            var nextNum = (await _db.Prescriptions.MaxAsync(p => (int?)p.Id, innerCt) ?? 0) + 1;

            var created = new Prescription
            {
                PrescriptionNumber = $"RX-{now:yyyy}-{nextNum:D4}",
                PatientId = request.PatientId,
                DoctorId = doctorId,
                MedicalRecordId = request.MedicalRecordId,
                AppointmentId = request.AppointmentId,
                IssuedAtUtc = now,
                Notes = request.Notes?.Trim()
            };

            foreach (var item in request.Items)
            {
                created.Items.Add(new PrescriptionItem
                {
                    MedicationName = item.MedicationName.Trim(),
                    Dosage = item.Dosage.Trim(),
                    Frequency = item.Frequency.Trim(),
                    DurationDays = item.DurationDays,
                    Quantity = item.Quantity?.Trim(),
                    Instructions = item.Instructions?.Trim()
                });
            }

            _db.Prescriptions.Add(created);
            await _db.SaveChangesAsync(innerCt);
            return created;
        }, ct);

        await _audit.LogAsync("PrescriptionIssued", nameof(Prescription), rx.Id.ToString(), null, new { rx.PrescriptionNumber, request.PatientId }, ct: ct);
        return await GetByIdAsync(rx.Id, ct);
    }

    private static PrescriptionDto MapDto(Prescription p) =>
        new(
            p.Id,
            p.PrescriptionNumber,
            p.PatientId,
            p.Patient.FullName,
            p.DoctorId,
            p.Doctor.FullName,
            p.Doctor.Specialization,
            p.MedicalRecordId,
            p.AppointmentId,
            p.IssuedAtUtc,
            p.Notes,
            p.Items.Select(i => new PrescriptionItemDto(
                i.Id, i.MedicationName, i.Dosage, i.Frequency, i.DurationDays, i.Quantity, i.Instructions)).ToList());
}
