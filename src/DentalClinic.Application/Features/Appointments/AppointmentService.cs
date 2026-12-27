using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Appointments;

public sealed record AppointmentDto(
    int Id,
    int PatientId,
    string PatientCode,
    string PatientName,
    string PatientPhone,
    bool PatientHasMedicalAlerts,
    int DoctorId,
    string DoctorName,
    string DoctorSpecialization,
    string DoctorColorHex,
    int? OperatoryId,
    string? OperatoryName,
    int? TreatmentItemId,
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    int DurationMinutes,
    AppointmentStatus Status,
    string VisitType,
    string? Notes,
    string? CancellationReason,
    DateTime? CheckedInAtUtc,
    DateTime? CompletedAtUtc,
    byte[] RowVersion,
    DateTime CreatedAtUtc);

public sealed record CreateAppointmentRequest(
    int PatientId,
    int DoctorId,
    int? OperatoryId,
    int? TreatmentItemId,
    DateTime StartAtUtc,
    int DurationMinutes,
    string VisitType,
    string? Notes);

public sealed record UpdateAppointmentRequest(
    int DoctorId,
    int? OperatoryId,
    DateTime StartAtUtc,
    int DurationMinutes,
    string VisitType,
    string? Notes,
    byte[]? RowVersion);

public sealed record UpdateAppointmentStatusRequest(
    AppointmentStatus NewStatus,
    string? CancellationReason);

public sealed class CreateAppointmentRequestValidator : AbstractValidator<CreateAppointmentRequest>
{
    public CreateAppointmentRequestValidator()
    {
        RuleFor(x => x.PatientId).GreaterThan(0);
        RuleFor(x => x.DoctorId).GreaterThan(0);
        RuleFor(x => x.DurationMinutes).InclusiveBetween(10, 480)
            .Must(d => d % 5 == 0).WithMessage("Duration must be a multiple of 5 minutes.");
        RuleFor(x => x.VisitType).NotEmpty().MaximumLength(80);
        RuleFor(x => x.Notes).MaximumLength(500);
    }
}

public sealed class UpdateAppointmentRequestValidator : AbstractValidator<UpdateAppointmentRequest>
{
    public UpdateAppointmentRequestValidator()
    {
        RuleFor(x => x.DoctorId).GreaterThan(0);
        RuleFor(x => x.DurationMinutes).InclusiveBetween(10, 480)
            .Must(d => d % 5 == 0).WithMessage("Duration must be a multiple of 5 minutes.");
        RuleFor(x => x.VisitType).NotEmpty().MaximumLength(80);
        RuleFor(x => x.Notes).MaximumLength(500);
    }
}

public sealed class UpdateAppointmentStatusRequestValidator : AbstractValidator<UpdateAppointmentStatusRequest>
{
    public UpdateAppointmentStatusRequestValidator()
    {
        RuleFor(x => x.NewStatus).IsInEnum();
        RuleFor(x => x.CancellationReason).MaximumLength(300);
    }
}

public interface IAppointmentService
{
    Task<PagedResult<AppointmentDto>> ListAsync(
        PagedQuery query,
        DateTime? fromUtc,
        DateTime? toUtc,
        int? doctorId,
        int? patientId,
        int? operatoryId,
        AppointmentStatus? status,
        CancellationToken ct = default);

    Task<AppointmentDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<AppointmentDto> CreateAsync(CreateAppointmentRequest request, CancellationToken ct = default);
    Task<AppointmentDto> UpdateAsync(int id, UpdateAppointmentRequest request, CancellationToken ct = default);
    Task<AppointmentDto> TransitionStatusAsync(int id, UpdateAppointmentStatusRequest request, CancellationToken ct = default);
}

public class AppointmentService : IAppointmentService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<CreateAppointmentRequest> _createValidator;
    private readonly IValidator<UpdateAppointmentRequest> _updateValidator;
    private readonly IValidator<UpdateAppointmentStatusRequest> _statusValidator;

    public AppointmentService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<CreateAppointmentRequest> createValidator,
        IValidator<UpdateAppointmentRequest> updateValidator,
        IValidator<UpdateAppointmentStatusRequest> statusValidator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _statusValidator = statusValidator;
    }

    public async Task<PagedResult<AppointmentDto>> ListAsync(
        PagedQuery query,
        DateTime? fromUtc,
        DateTime? toUtc,
        int? doctorId,
        int? patientId,
        int? operatoryId,
        AppointmentStatus? status,
        CancellationToken ct = default)
    {
        var q = _db.Appointments.AsNoTracking();

        if (IsPatientOnly())
        {
            var ownPatientId = RequireOwnPatientId();
            if (patientId.HasValue && patientId.Value != ownPatientId)
                throw new ForbiddenException("Patients may only access their own appointments.");
            patientId = ownPatientId;
        }
        else if (IsDoctorOnly())
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            if (doctorId.HasValue && doctorId.Value != ownDoctorId)
                throw new ForbiddenException("Doctors may only access their own appointments.");
            doctorId = ownDoctorId;
        }

        if (fromUtc.HasValue)
        {
            var fromNorm = NormalizeUtc(fromUtc.Value);
            q = q.Where(a => a.EndAtUtc >= fromNorm);
        }
        if (toUtc.HasValue)
        {
            var toNorm = NormalizeUtc(toUtc.Value);
            q = q.Where(a => a.StartAtUtc <= toNorm);
        }
        if (doctorId.HasValue) q = q.Where(a => a.DoctorId == doctorId.Value);
        if (patientId.HasValue) q = q.Where(a => a.PatientId == patientId.Value);
        if (operatoryId.HasValue) q = q.Where(a => a.OperatoryId == operatoryId.Value);
        if (status.HasValue) q = q.Where(a => a.Status == status.Value);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(a =>
                (a.Patient.FirstName + " " + a.Patient.LastName).ToLower().Contains(s) ||
                a.Patient.PatientCode.ToLower().Contains(s) ||
                a.Doctor.FullName.ToLower().Contains(s) ||
                a.VisitType.ToLower().Contains(s));
        }

        bool isClinicalOrFrontDesk =
            _currentUser.IsInRole(ClinicRoles.Admin) ||
            _currentUser.IsInRole(ClinicRoles.Doctor) ||
            _currentUser.IsInRole(ClinicRoles.Receptionist);
        bool isAccountantOnly = IsAccountantOnly();

        var ordered = query.SortDescending
            ? q.OrderByDescending(a => a.StartAtUtc)
            : q.OrderBy(a => a.StartAtUtc);

        return await ordered
            .Select(a => new AppointmentDto(
                a.Id,
                a.PatientId,
                a.Patient.PatientCode,
                a.Patient.LastName == "-" || a.Patient.LastName == "" ? a.Patient.FirstName : a.Patient.FirstName + " " + a.Patient.LastName,
                isAccountantOnly ? string.Empty : a.Patient.Phone,
                isClinicalOrFrontDesk && ((a.Patient.Allergies != null && a.Patient.Allergies != "") || (a.Patient.ChronicConditions != null && a.Patient.ChronicConditions != "")),
                a.DoctorId,
                a.Doctor.FullName,
                a.Doctor.Specialization,
                a.Doctor.ColorHex,
                a.OperatoryId,
                a.Operatory != null ? a.Operatory.Name : null,
                a.TreatmentItemId,
                a.StartAtUtc,
                a.EndAtUtc,
                a.DurationMinutes,
                a.Status,
                a.VisitType,
                isAccountantOnly ? null : a.Notes,
                a.CancellationReason,
                a.CheckedInAtUtc,
                a.CompletedAtUtc,
                a.RowVersion,
                a.CreatedAtUtc))
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);
    }

    public async Task<AppointmentDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        bool isClinicalOrFrontDesk =
            _currentUser.IsInRole(ClinicRoles.Admin) ||
            _currentUser.IsInRole(ClinicRoles.Doctor) ||
            _currentUser.IsInRole(ClinicRoles.Receptionist);
        bool isAccountantOnly = IsAccountantOnly();

        var dto = await _db.Appointments.AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new AppointmentDto(
                a.Id,
                a.PatientId,
                a.Patient.PatientCode,
                a.Patient.LastName == "-" || a.Patient.LastName == "" ? a.Patient.FirstName : a.Patient.FirstName + " " + a.Patient.LastName,
                isAccountantOnly ? string.Empty : a.Patient.Phone,
                isClinicalOrFrontDesk && ((a.Patient.Allergies != null && a.Patient.Allergies != "") || (a.Patient.ChronicConditions != null && a.Patient.ChronicConditions != "")),
                a.DoctorId,
                a.Doctor.FullName,
                a.Doctor.Specialization,
                a.Doctor.ColorHex,
                a.OperatoryId,
                a.Operatory != null ? a.Operatory.Name : null,
                a.TreatmentItemId,
                a.StartAtUtc,
                a.EndAtUtc,
                a.DurationMinutes,
                a.Status,
                a.VisitType,
                isAccountantOnly ? null : a.Notes,
                a.CancellationReason,
                a.CheckedInAtUtc,
                a.CompletedAtUtc,
                a.RowVersion,
                a.CreatedAtUtc))
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException(nameof(Appointment), id);

        if (IsPatientOnly() && dto.PatientId != RequireOwnPatientId())
            throw new ForbiddenException("Patients may only access their own appointments.");

        if (IsDoctorOnly())
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            if (dto.DoctorId != ownDoctorId)
                throw new ForbiddenException("Doctors may only access their own appointments.");
        }

        return dto;
    }

    public async Task<AppointmentDto> CreateAsync(CreateAppointmentRequest request, CancellationToken ct = default)
    {
        if (IsPatientOnly())
        {
            var ownPatientId = RequireOwnPatientId();
            if (request.PatientId > 0 && request.PatientId != ownPatientId)
                throw new ForbiddenException("Patients may only book appointments for themselves.");
            request = request with { PatientId = ownPatientId, TreatmentItemId = null };
        }

        await _createValidator.EnsureValidAsync(request, ct);

        var startUtc = NormalizeUtc(request.StartAtUtc);
        if (startUtc > DateTime.MaxValue.AddMinutes(-request.DurationMinutes - 1))
            throw new ValidationAppException("startAtUtc", "Appointment start time is out of valid range.");
        var endUtc = startUtc.AddMinutes(request.DurationMinutes);

        if (startUtc < _dateTime.UtcNow.AddMinutes(-5))
            throw new ValidationAppException("startAtUtc", "Appointments cannot be booked in the past.");

        var patientActive = await _db.Patients.AnyAsync(p => p.Id == request.PatientId && p.IsActive, ct);
        if (!patientActive)
            throw new NotFoundException("Active Patient", request.PatientId);

        if (request.TreatmentItemId.HasValue)
        {
            var validItem = await _db.TreatmentItems
                .AnyAsync(ti => ti.Id == request.TreatmentItemId.Value
                    && ti.TreatmentPlan.PatientId == request.PatientId
                    && ti.TreatmentPlan.Status != TreatmentPlanStatus.Cancelled
                    && ti.Status != TreatmentItemStatus.Cancelled
                    && ti.Status != TreatmentItemStatus.Completed, ct);
            if (!validItem)
                throw new ValidationAppException("treatmentItemId", "Specified treatment item does not belong to this patient, is cancelled, or is already completed.");
        }

        var createdId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync($"DCMS_PatientBooking_{request.PatientId}", innerCt);
            await _db.AcquireBookingLockAsync(request.DoctorId, request.OperatoryId, innerCt);
            await ValidateDoctorScheduleAndConflictsAsync(request.PatientId, request.DoctorId, request.OperatoryId, startUtc, endUtc, excludeAppointmentId: null, innerCt);

            var entity = new Appointment
            {
                PatientId = request.PatientId,
                DoctorId = request.DoctorId,
                OperatoryId = request.OperatoryId,
                TreatmentItemId = request.TreatmentItemId,
                StartAtUtc = startUtc,
                EndAtUtc = endUtc,
                DurationMinutes = request.DurationMinutes,
                Status = AppointmentStatus.Scheduled,
                VisitType = request.VisitType.Trim(),
                Notes = request.Notes?.Trim(),
                CreatedByUserId = _currentUser.UserIdRequired
            };

            _db.Appointments.Add(entity);
            await _db.SaveChangesAsync(innerCt);
            return entity.Id;
        }, ct);

        await _audit.LogAsync("AppointmentCreated", nameof(Appointment), createdId.ToString(), null, new { request.PatientId, request.DoctorId, startUtc, request.DurationMinutes }, ct: ct);
        return await GetByIdAsync(createdId, ct);
    }

    public async Task<AppointmentDto> UpdateAsync(int id, UpdateAppointmentRequest request, CancellationToken ct = default)
    {
        await _updateValidator.EnsureValidAsync(request, ct);

        var startUtc = NormalizeUtc(request.StartAtUtc);
        if (startUtc > DateTime.MaxValue.AddMinutes(-request.DurationMinutes - 1))
            throw new ValidationAppException("startAtUtc", "Appointment start time is out of valid range.");
        var endUtc = startUtc.AddMinutes(request.DurationMinutes);

        if (startUtc < _dateTime.UtcNow.AddMinutes(-5))
            throw new ValidationAppException("startAtUtc", "Appointments cannot be rescheduled into the past.");

        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            var patientId = await _db.Appointments.AsNoTracking()
                .Where(a => a.Id == id)
                .Select(a => (int?)a.PatientId)
                .FirstOrDefaultAsync(innerCt)
                ?? throw new NotFoundException(nameof(Appointment), id);

            // Preserve fixed lock hierarchy Patient -> Doctor -> Operatory before reading mutable row
            await _db.AcquireNamedLockAsync($"DCMS_PatientBooking_{patientId}", innerCt);
            await _db.AcquireBookingLockAsync(request.DoctorId, request.OperatoryId, innerCt);

            var existing = await _db.Appointments.FirstOrDefaultAsync(a => a.Id == id, innerCt)
                ?? throw new NotFoundException(nameof(Appointment), id);

            if (existing.IsTerminal)
                throw new ConflictException($"Appointment #{id} is in terminal status '{existing.Status}' and cannot be rescheduled.");

            if (existing.Status is not (AppointmentStatus.Scheduled or AppointmentStatus.Confirmed))
                throw new ConflictException($"Only scheduled or confirmed appointments can be rescheduled (current status: '{existing.Status}').");

            bool patientOnly = IsPatientOnly();
            if (patientOnly && existing.PatientId != RequireOwnPatientId())
                throw new ForbiddenException("Patients may only reschedule their own appointments.");

            if (request.RowVersion is { Length: > 0 })
            {
                if (!existing.RowVersion.SequenceEqual(request.RowVersion))
                    throw new ConflictException("Appointment was modified by another user. Please refresh.");
            }

            await ValidateDoctorScheduleAndConflictsAsync(existing.PatientId, request.DoctorId, request.OperatoryId, startUtc, endUtc, excludeAppointmentId: id, innerCt);

            existing.DoctorId = request.DoctorId;
            existing.OperatoryId = request.OperatoryId;
            existing.StartAtUtc = startUtc;
            existing.EndAtUtc = endUtc;
            existing.DurationMinutes = request.DurationMinutes;
            existing.VisitType = request.VisitType.Trim();
            existing.Notes = request.Notes?.Trim();
            if (patientOnly && existing.Status == AppointmentStatus.Confirmed)
                existing.Status = AppointmentStatus.Scheduled;

            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Appointment was concurrently modified. Please refresh and retry.");
            }
            return true;
        }, ct);

        await _audit.LogAsync("AppointmentRescheduled", nameof(Appointment), id.ToString(), null, new { request.DoctorId, startUtc, request.DurationMinutes }, ct: ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<AppointmentDto> TransitionStatusAsync(int id, UpdateAppointmentStatusRequest request, CancellationToken ct = default)
    {
        await _statusValidator.EnsureValidAsync(request, ct);

        var appt = await _db.Appointments.FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new NotFoundException(nameof(Appointment), id);

        if (IsPatientOnly())
        {
            if (appt.PatientId != RequireOwnPatientId())
                throw new ForbiddenException("Patients may only manage their own appointments.");

            if (request.NewStatus != AppointmentStatus.Cancelled)
                throw new ForbiddenException("Patients may only cancel their own appointments.");

            if (appt.Status == AppointmentStatus.CheckedIn)
                throw new ForbiddenException("Cannot cancel an appointment after check-in. Please contact the clinic reception.");
        }
        else if (!_currentUser.IsInRole(ClinicRoles.Admin))
        {
            bool isDoctor = _currentUser.IsInRole(ClinicRoles.Doctor);
            bool isReceptionist = _currentUser.IsInRole(ClinicRoles.Receptionist);

            if (isDoctor && !isReceptionist)
            {
                if (_currentUser.DoctorId != appt.DoctorId)
                    throw new ForbiddenException("Doctors can only update status for their own appointments.");

                var isActiveDoctor = await _db.Doctors.AsNoTracking()
                    .AnyAsync(d => d.Id == _currentUser.DoctorId && d.IsActive, ct);
                if (!isActiveDoctor)
                    throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

                if (request.NewStatus is not (AppointmentStatus.Confirmed or AppointmentStatus.Rejected or AppointmentStatus.CheckedIn or AppointmentStatus.Completed or AppointmentStatus.NoShow))
                    throw new ForbiddenException("Doctors may only confirm, reject, check in, complete, or mark NoShow on their assigned appointments.");
            }
            else if (isReceptionist && !isDoctor)
            {
                if (request.NewStatus == AppointmentStatus.Completed)
                    throw new ForbiddenException("Only the treating Doctor or Admin can mark an appointment Completed.");
            }
        }

        if (request.NewStatus == AppointmentStatus.NoShow && appt.StartAtUtc > _dateTime.UtcNow.AddMinutes(30))
            throw new DomainException("Cannot mark a future appointment as NoShow before its scheduled start time.");

        var prevStatus = appt.Status;
        appt.TransitionTo(request.NewStatus, request.CancellationReason, _dateTime.UtcNow);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("Appointment was concurrently modified. Please refresh and retry.");
        }

        await _audit.LogAsync("AppointmentStatusChanged", nameof(Appointment), id.ToString(), new { status = prevStatus }, new { status = appt.Status }, ct: ct);
        return await GetByIdAsync(id, ct);
    }

    private async Task ValidateDoctorScheduleAndConflictsAsync(
        int patientId,
        int doctorId,
        int? operatoryId,
        DateTime startUtc,
        DateTime endUtc,
        int? excludeAppointmentId,
        CancellationToken ct)
    {
        var doctor = await _db.Doctors.AsNoTracking()
            .Include(d => d.Schedules)
            .FirstOrDefaultAsync(d => d.Id == doctorId && d.IsActive, ct)
            ?? throw new NotFoundException("Active Doctor", doctorId);

        if (operatoryId.HasValue)
        {
            var opExists = await _db.Operatories.AnyAsync(o => o.Id == operatoryId.Value && o.IsActive, ct);
            if (!opExists)
                throw new NotFoundException("Active Operatory", operatoryId.Value);
        }

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);

        var startLocal = TimeZoneInfo.ConvertTimeFromUtc(startUtc, tz);
        var endLocal = TimeZoneInfo.ConvertTimeFromUtc(endUtc, tz);

        if (startLocal.Date != endLocal.Date)
            throw new ValidationAppException("startAtUtc", "Appointment cannot span across midnight in clinic local time.");

        var startTime = TimeOnly.FromDateTime(startLocal);
        var endTime = TimeOnly.FromDateTime(endLocal);

        var coversSchedule = doctor.Schedules.Any(s =>
            s.IsActive &&
            s.DayOfWeek == startLocal.DayOfWeek &&
            s.StartTime <= startTime &&
            s.EndTime >= endTime);

        if (!coversSchedule)
            throw new DomainException($"Doctor '{doctor.FullName}' is not scheduled to work on {startLocal.DayOfWeek} between {startTime:HH:mm} and {endTime:HH:mm}.");

        var hasTimeOff = await _db.DoctorTimeOffs.AnyAsync(t =>
            t.DoctorId == doctorId &&
            t.IsApproved &&
            t.StartAtUtc < endUtc &&
            t.EndAtUtc > startUtc, ct);

        if (hasTimeOff)
            throw new ConflictException($"Doctor '{doctor.FullName}' has approved time-off during the requested time slot.");

        var doctorConflict = await _db.Appointments.AnyAsync(a =>
            a.DoctorId == doctorId &&
            (!excludeAppointmentId.HasValue || a.Id != excludeAppointmentId.Value) &&
            a.Status != AppointmentStatus.Cancelled &&
            a.Status != AppointmentStatus.NoShow &&
            a.Status != AppointmentStatus.Rejected &&
            a.StartAtUtc < endUtc &&
            a.EndAtUtc > startUtc, ct);

        if (doctorConflict)
            throw new ConflictException($"Doctor '{doctor.FullName}' already has an overlapping appointment during this time window.");

        var patientConflict = await _db.Appointments.AnyAsync(a =>
            a.PatientId == patientId &&
            (!excludeAppointmentId.HasValue || a.Id != excludeAppointmentId.Value) &&
            a.Status != AppointmentStatus.Cancelled &&
            a.Status != AppointmentStatus.NoShow &&
            a.Status != AppointmentStatus.Rejected &&
            a.StartAtUtc < endUtc &&
            a.EndAtUtc > startUtc, ct);

        if (patientConflict)
            throw new ConflictException("This patient already has an overlapping appointment during the requested time window.");

        if (operatoryId.HasValue)
        {
            var operatoryConflict = await _db.Appointments.AnyAsync(a =>
                a.OperatoryId == operatoryId.Value &&
                (!excludeAppointmentId.HasValue || a.Id != excludeAppointmentId.Value) &&
                a.Status != AppointmentStatus.Cancelled &&
                a.Status != AppointmentStatus.NoShow &&
                a.Status != AppointmentStatus.Rejected &&
                a.StartAtUtc < endUtc &&
                a.EndAtUtc > startUtc, ct);

            if (operatoryConflict)
                throw new ConflictException("The selected dental chair/operatory is already reserved during this time window.");
        }
    }

    private bool IsPatientOnly() =>
        _currentUser.IsInRole(ClinicRoles.Patient) &&
        !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));

    private bool IsDoctorOnly() =>
        _currentUser.IsInRole(ClinicRoles.Doctor) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Receptionist);

    private bool IsAccountantOnly() =>
        _currentUser.IsInRole(ClinicRoles.Accountant) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Doctor) &&
        !_currentUser.IsInRole(ClinicRoles.Receptionist);

    private int RequireOwnPatientId() =>
        _currentUser.PatientId
        ?? throw new ForbiddenException("Your account is not linked to an active patient profile.");

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
