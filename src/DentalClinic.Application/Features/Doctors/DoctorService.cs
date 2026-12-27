using DentalClinic.Application.Common;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Doctors;

public sealed record DoctorDto(
    int Id,
    int UserId,
    string DoctorCode,
    string FullName,
    string Specialization,
    string LicenseNumber,
    string Phone,
    decimal ConsultationFee,
    string ColorHex,
    bool IsActive,
    IReadOnlyList<DoctorScheduleDto> Schedules);

public sealed record DoctorScheduleDto(
    int Id,
    DayOfWeek DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int? DefaultOperatoryId,
    string? DefaultOperatoryName,
    bool IsActive);

public sealed record DoctorTimeOffDto(
    int Id,
    int DoctorId,
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    string Reason,
    bool IsApproved,
    DateTime CreatedAtUtc);

public sealed record AvailableSlotDto(
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    int? SuggestedOperatoryId);

public sealed record CreateDoctorRequest(
    int UserId,
    string FullName,
    string Specialization,
    string LicenseNumber,
    string Phone,
    decimal ConsultationFee,
    string ColorHex = "#0D9488");

public sealed record UpdateDoctorRequest(
    string FullName,
    string Specialization,
    string LicenseNumber,
    string Phone,
    decimal ConsultationFee,
    string ColorHex,
    bool IsActive);

public sealed record ScheduleWindowItem(
    DayOfWeek DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int? DefaultOperatoryId,
    bool IsActive = true);

public sealed record ReplaceDoctorSchedulesRequest(IReadOnlyList<ScheduleWindowItem> Schedules);
public sealed record CreateDoctorTimeOffRequest(DateTime StartAtUtc, DateTime EndAtUtc, string Reason);

public sealed class CreateDoctorRequestValidator : AbstractValidator<CreateDoctorRequest>
{
    public CreateDoctorRequestValidator()
    {
        RuleFor(x => x.UserId).GreaterThan(0);
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Specialization).NotEmpty().MaximumLength(100);
        RuleFor(x => x.LicenseNumber).NotEmpty().MaximumLength(50);
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(30);
        RuleFor(x => x.ConsultationFee).GreaterThanOrEqualTo(0m).LessThanOrEqualTo(1_000_000m).PrecisionScale(18, 2, true);
        RuleFor(x => x.ColorHex).NotEmpty().MaximumLength(10)
            .Matches("^#[0-9A-Fa-f]{6}$").WithMessage("ColorHex must be a valid 6-digit hex color (e.g., #0D9488).");
    }
}

public interface IDoctorService
{
    Task<IReadOnlyList<DoctorDto>> ListAsync(string? search, string? specialization, bool? isActive, CancellationToken ct = default);
    Task<DoctorDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<DoctorDto> CreateAsync(CreateDoctorRequest request, CancellationToken ct = default);
    Task<DoctorDto> UpdateAsync(int id, UpdateDoctorRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<DoctorScheduleDto>> ReplaceSchedulesAsync(int doctorId, ReplaceDoctorSchedulesRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<DoctorTimeOffDto>> ListTimeOffsAsync(int doctorId, DateTime? fromUtc, CancellationToken ct = default);
    Task<DoctorTimeOffDto> CreateTimeOffAsync(int doctorId, CreateDoctorTimeOffRequest request, CancellationToken ct = default);
    Task DeleteTimeOffAsync(int doctorId, int timeOffId, CancellationToken ct = default);
    Task<IReadOnlyList<AvailableSlotDto>> GetAvailabilityAsync(int doctorId, DateOnly clinicDate, int? durationMinutes, CancellationToken ct = default);
}

public class DoctorService : IDoctorService
{
    private readonly IApplicationDbContext _db;
    private readonly IIdentityService _identity;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IDentalKnowledgeBase _knowledgeBase;
    private readonly IValidator<CreateDoctorRequest> _createValidator;

    public DoctorService(
        IApplicationDbContext db,
        IIdentityService identity,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IDentalKnowledgeBase knowledgeBase,
        IValidator<CreateDoctorRequest> createValidator)
    {
        _db = db;
        _identity = identity;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _knowledgeBase = knowledgeBase;
        _createValidator = createValidator;
    }

    public async Task<IReadOnlyList<DoctorDto>> ListAsync(string? search, string? specialization, bool? isActive, CancellationToken ct = default)
    {
        if (IsPatientOnly())
            isActive = true;

        var q = _db.Doctors.AsNoTracking().Include(d => d.Schedules).ThenInclude(s => s.DefaultOperatory).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(d => d.FullName.ToLower().Contains(s) || d.DoctorCode.ToLower().Contains(s) || d.Specialization.ToLower().Contains(s));
        }

        if (!string.IsNullOrWhiteSpace(specialization))
            q = q.Where(d => d.Specialization.ToLower().Contains(specialization.Trim().ToLower()));

        if (isActive.HasValue)
            q = q.Where(d => d.IsActive == isActive.Value);

        var doctors = await q.OrderBy(d => d.FullName).ToListAsync(ct);
        return doctors.Select(MapDoctor).ToList();
    }

    public async Task<DoctorDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var doc = await _db.Doctors.AsNoTracking()
            .Include(d => d.Schedules)
            .ThenInclude(s => s.DefaultOperatory)
            .FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException(nameof(Doctor), id);

        if (IsPatientOnly() && !doc.IsActive)
            throw new NotFoundException(nameof(Doctor), id);

        return MapDoctor(doc);
    }

    public async Task<DoctorDto> CreateAsync(CreateDoctorRequest request, CancellationToken ct = default)
    {
        await _createValidator.EnsureValidAsync(request, ct);

        if (!await _identity.UserExistsInRoleAsync(request.UserId, ClinicRoles.Doctor, ct))
            throw new ValidationAppException("userId", $"User #{request.UserId} does not exist or does not hold the '{ClinicRoles.Doctor}' role.");

        if (await _db.Doctors.AnyAsync(d => d.UserId == request.UserId, ct))
            throw new ConflictException($"User #{request.UserId} is already linked to an existing Doctor profile.");

        var license = request.LicenseNumber.Trim();
        if (await _db.Doctors.AnyAsync(d => d.LicenseNumber == license, ct))
            throw new ConflictException($"A doctor with license number '{license}' already exists.");

        var createdId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_CodeGen_Doctor", innerCt);
            var nextNum = (await _db.Doctors.MaxAsync(d => (int?)d.Id, innerCt) ?? 0) + 1;
            var entity = new Doctor
            {
                UserId = request.UserId,
                DoctorCode = $"DOC-{nextNum:D3}",
                FullName = request.FullName.Trim(),
                Specialization = request.Specialization.Trim(),
                LicenseNumber = license,
                Phone = request.Phone.Trim(),
                ConsultationFee = Math.Round(request.ConsultationFee, 2, MidpointRounding.AwayFromZero),
                ColorHex = request.ColorHex.Trim(),
                IsActive = true
            };

            _db.Doctors.Add(entity);
            await _db.SaveChangesAsync(innerCt);
            return entity;
        }, ct);

        _knowledgeBase.Invalidate();
        await _audit.LogAsync("DoctorCreated", nameof(Doctor), createdId.Id.ToString(), null, new { createdId.DoctorCode, createdId.UserId }, ct: ct);

        return await GetByIdAsync(createdId.Id, ct);
    }

    public async Task<DoctorDto> UpdateAsync(int id, UpdateDoctorRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.FullName) || request.FullName.Trim().Length > 150)
            throw new ValidationAppException("fullName", "Full name is required and cannot exceed 150 characters.");
        if (string.IsNullOrWhiteSpace(request.Specialization) || request.Specialization.Trim().Length > 100)
            throw new ValidationAppException("specialization", "Specialization is required and cannot exceed 100 characters.");
        if (string.IsNullOrWhiteSpace(request.LicenseNumber) || request.LicenseNumber.Trim().Length > 50)
            throw new ValidationAppException("licenseNumber", "License number is required and cannot exceed 50 characters.");
        if (string.IsNullOrWhiteSpace(request.Phone) || request.Phone.Trim().Length > 30)
            throw new ValidationAppException("phone", "Phone is required and cannot exceed 30 characters.");
        if (string.IsNullOrWhiteSpace(request.ColorHex) || !System.Text.RegularExpressions.Regex.IsMatch(request.ColorHex.Trim(), "^#[0-9A-Fa-f]{6}$"))
            throw new ValidationAppException("colorHex", "ColorHex must be a valid 6-digit hex color (e.g., #0D9488).");
        if (request.ConsultationFee < 0m || request.ConsultationFee > 1_000_000m || decimal.Round(request.ConsultationFee, 2) != request.ConsultationFee)
            throw new ValidationAppException("consultationFee", "Consultation fee must be between 0 and 1,000,000 with at most 2 decimal places.");

        var doc = await _db.Doctors.FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException(nameof(Doctor), id);

        if (!_currentUser.IsInRole(ClinicRoles.Admin) && _currentUser.DoctorId != id)
            throw new ForbiddenException("Doctors may only update their own profile.");

        var license = request.LicenseNumber.Trim();
        if (await _db.Doctors.AnyAsync(d => d.Id != id && d.LicenseNumber == license, ct))
            throw new ConflictException($"License number '{license}' belongs to another doctor.");

        doc.Phone = request.Phone.Trim();
        doc.ColorHex = request.ColorHex.Trim();

        if (_currentUser.IsInRole(ClinicRoles.Admin))
        {
            if (doc.IsActive && !request.IsActive)
            {
                var hasFutureBookings = await _db.Appointments.AnyAsync(a =>
                    a.DoctorId == id &&
                    a.StartAtUtc >= _dateTime.UtcNow &&
                    a.Status != AppointmentStatus.Cancelled &&
                    a.Status != AppointmentStatus.NoShow &&
                    a.Status != AppointmentStatus.Rejected &&
                    a.Status != AppointmentStatus.Completed, ct);
                if (hasFutureBookings)
                    throw new ConflictException("Cannot deactivate a doctor who has future active appointments. Reassign or cancel them first.");
            }

            doc.FullName = request.FullName.Trim();
            doc.Specialization = request.Specialization.Trim();
            doc.LicenseNumber = license;
            doc.ConsultationFee = Math.Round(request.ConsultationFee, 2, MidpointRounding.AwayFromZero);
            doc.IsActive = request.IsActive;
        }

        await _db.SaveChangesAsync(ct);
        _knowledgeBase.Invalidate();
        await _audit.LogAsync("DoctorUpdated", nameof(Doctor), doc.Id.ToString(), ct: ct);
        return await GetByIdAsync(doc.Id, ct);
    }

    public async Task<IReadOnlyList<DoctorScheduleDto>> ReplaceSchedulesAsync(
        int doctorId,
        ReplaceDoctorSchedulesRequest request,
        CancellationToken ct = default)
    {
        if (request.Schedules is null)
            throw new ValidationAppException("schedules", "Schedules list is required.");

        var requestedOpIds = request.Schedules
            .Where(s => s.DefaultOperatoryId.HasValue)
            .Select(s => s.DefaultOperatoryId!.Value)
            .Distinct()
            .ToList();

        var validOpIds = requestedOpIds.Count == 0
            ? new HashSet<int>()
            : await _db.Operatories.AsNoTracking()
                .Where(o => requestedOpIds.Contains(o.Id) && o.IsActive)
                .Select(o => o.Id)
                .ToHashSetAsync(ct);

        foreach (var item in request.Schedules)
        {
            if (!Enum.IsDefined(item.DayOfWeek))
                throw new ValidationAppException("schedules", $"Invalid day of week '{item.DayOfWeek}'.");

            if (item.EndTime <= item.StartTime)
                throw new ValidationAppException("schedules", $"End time must be after start time for {item.DayOfWeek}.");

            if (item.DefaultOperatoryId.HasValue && !validOpIds.Contains(item.DefaultOperatoryId.Value))
                throw new NotFoundException(nameof(Operatory), item.DefaultOperatoryId.Value);
        }

        // Prevent overlapping active windows on the same day
        foreach (var group in request.Schedules.Where(s => s.IsActive).GroupBy(s => s.DayOfWeek))
        {
            var ordered = group.OrderBy(s => s.StartTime).ToList();
            for (int i = 1; i < ordered.Count; i++)
            {
                if (ordered[i].StartTime < ordered[i - 1].EndTime)
                    throw new ValidationAppException("schedules", $"Overlapping schedule windows provided on {group.Key}.");
            }
        }

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);

        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireBookingLockAsync(doctorId, null, innerCt);

            var doctor = await _db.Doctors.Include(d => d.Schedules).FirstOrDefaultAsync(d => d.Id == doctorId, innerCt)
                ?? throw new NotFoundException(nameof(Doctor), doctorId);

            // Ensure no future active appointments are orphaned outside the new schedule windows
            var futureAppts = await _db.Appointments.AsNoTracking()
                .Where(a => a.DoctorId == doctorId &&
                            a.StartAtUtc >= _dateTime.UtcNow &&
                            a.Status != AppointmentStatus.Cancelled &&
                            a.Status != AppointmentStatus.NoShow &&
                            a.Status != AppointmentStatus.Rejected &&
                            a.Status != AppointmentStatus.Completed)
                .Select(a => new { a.Id, a.StartAtUtc, a.EndAtUtc })
                .ToListAsync(innerCt);

            foreach (var appt in futureAppts)
            {
                var startLocal = TimeZoneInfo.ConvertTimeFromUtc(appt.StartAtUtc, tz);
                var endLocal = TimeZoneInfo.ConvertTimeFromUtc(appt.EndAtUtc, tz);
                var st = TimeOnly.FromDateTime(startLocal);
                var et = TimeOnly.FromDateTime(endLocal);
                bool covered = request.Schedules.Any(s =>
                    s.IsActive && s.DayOfWeek == startLocal.DayOfWeek && s.StartTime <= st && s.EndTime >= et);
                if (!covered)
                    throw new ConflictException($"Cannot update schedule: future active appointment #{appt.Id} on {startLocal:yyyy-MM-dd HH:mm} would fall outside working hours.");
            }

            _db.DoctorSchedules.RemoveRange(doctor.Schedules);
            foreach (var item in request.Schedules)
            {
                _db.DoctorSchedules.Add(new DoctorSchedule
                {
                    DoctorId = doctorId,
                    DayOfWeek = item.DayOfWeek,
                    StartTime = item.StartTime,
                    EndTime = item.EndTime,
                    DefaultOperatoryId = item.DefaultOperatoryId,
                    IsActive = item.IsActive
                });
            }

            await _db.SaveChangesAsync(innerCt);
            return true;
        }, ct);

        _knowledgeBase.Invalidate();
        await _audit.LogAsync("DoctorSchedulesUpdated", nameof(Doctor), doctorId.ToString(), ct: ct);

        return (await GetByIdAsync(doctorId, ct)).Schedules;
    }

    public async Task<IReadOnlyList<DoctorTimeOffDto>> ListTimeOffsAsync(int doctorId, DateTime? fromUtc, CancellationToken ct = default)
    {
        if (!await _db.Doctors.AnyAsync(d => d.Id == doctorId, ct))
            throw new NotFoundException(nameof(Doctor), doctorId);

        var q = _db.DoctorTimeOffs.AsNoTracking().Where(t => t.DoctorId == doctorId);
        if (fromUtc.HasValue)
        {
            var fromNorm = NormalizeUtc(fromUtc.Value);
            q = q.Where(t => t.EndAtUtc >= fromNorm);
        }

        bool canSeeReason = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.DoctorId == doctorId;
        return await q.OrderBy(t => t.StartAtUtc)
            .Select(t => new DoctorTimeOffDto(t.Id, t.DoctorId, t.StartAtUtc, t.EndAtUtc, canSeeReason ? t.Reason : "Unavailable", t.IsApproved, t.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<DoctorTimeOffDto> CreateTimeOffAsync(int doctorId, CreateDoctorTimeOffRequest request, CancellationToken ct = default)
    {
        var doctor = await _db.Doctors.AsNoTracking().FirstOrDefaultAsync(d => d.Id == doctorId, ct)
            ?? throw new NotFoundException(nameof(Doctor), doctorId);

        if (!_currentUser.IsInRole(ClinicRoles.Admin))
        {
            if (_currentUser.DoctorId != doctorId)
                throw new ForbiddenException("Doctors may only submit time-off for their own profile.");
            if (!doctor.IsActive)
                throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");
        }

        var startUtc = NormalizeUtc(request.StartAtUtc);
        var endUtc = NormalizeUtc(request.EndAtUtc);

        if (endUtc <= startUtc)
            throw new ValidationAppException("endAtUtc", "Time-off end time must be after start time.");

        if (endUtc <= _dateTime.UtcNow)
            throw new ValidationAppException("endAtUtc", "Time-off cannot be scheduled entirely in the past.");

        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 250)
            throw new ValidationAppException("reason", "Time-off reason is required and cannot exceed 250 characters.");

        var entity = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireBookingLockAsync(doctorId, null, innerCt);

            var hasOverlap = await _db.DoctorTimeOffs.AnyAsync(t =>
                t.DoctorId == doctorId &&
                t.StartAtUtc < endUtc &&
                t.EndAtUtc > startUtc, innerCt);
            if (hasOverlap)
                throw new ConflictException("An overlapping time-off window already exists for this doctor.");

            var hasBookings = await _db.Appointments.AnyAsync(a =>
                a.DoctorId == doctorId &&
                a.Status != AppointmentStatus.Cancelled &&
                a.Status != AppointmentStatus.NoShow &&
                a.Status != AppointmentStatus.Rejected &&
                a.StartAtUtc < endUtc &&
                a.EndAtUtc > startUtc, innerCt);

            if (hasBookings)
                throw new ConflictException("Doctor has existing active appointments during the requested time-off window. Reschedule or cancel them first.");

            var created = new DoctorTimeOff
            {
                DoctorId = doctorId,
                StartAtUtc = startUtc,
                EndAtUtc = endUtc,
                Reason = request.Reason.Trim(),
                IsApproved = true,
                CreatedAtUtc = _dateTime.UtcNow
            };

            _db.DoctorTimeOffs.Add(created);
            await _db.SaveChangesAsync(innerCt);
            return created;
        }, ct);

        await _audit.LogAsync("DoctorTimeOffCreated", nameof(DoctorTimeOff), entity.Id.ToString(), ct: ct);

        return new DoctorTimeOffDto(entity.Id, entity.DoctorId, entity.StartAtUtc, entity.EndAtUtc, entity.Reason, entity.IsApproved, entity.CreatedAtUtc);
    }

    public async Task DeleteTimeOffAsync(int doctorId, int timeOffId, CancellationToken ct = default)
    {
        if (!_currentUser.IsInRole(ClinicRoles.Admin) && _currentUser.DoctorId != doctorId)
            throw new ForbiddenException();

        var item = await _db.DoctorTimeOffs.FirstOrDefaultAsync(t => t.Id == timeOffId && t.DoctorId == doctorId, ct)
            ?? throw new NotFoundException(nameof(DoctorTimeOff), timeOffId);

        _db.DoctorTimeOffs.Remove(item);
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("DoctorTimeOffDeleted", nameof(DoctorTimeOff), timeOffId.ToString(), ct: ct);
    }

    public async Task<IReadOnlyList<AvailableSlotDto>> GetAvailabilityAsync(
        int doctorId,
        DateOnly clinicDate,
        int? durationMinutes,
        CancellationToken ct = default)
    {
        var doctor = await _db.Doctors.AsNoTracking()
            .Include(d => d.Schedules)
            .FirstOrDefaultAsync(d => d.Id == doctorId && d.IsActive, ct)
            ?? throw new NotFoundException(nameof(Doctor), doctorId);

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        int slotDuration = durationMinutes ?? settings.DefaultSlotMinutes;
        if (slotDuration is < 10 or > 480)
            throw new ValidationAppException("durationMinutes", "Duration must be between 10 and 480 minutes.");
        if (slotDuration % 5 != 0)
            throw new ValidationAppException("durationMinutes", "Duration must be a multiple of 5 minutes.");

        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);
        var schedulesForDay = doctor.Schedules
            .Where(s => s.IsActive && s.DayOfWeek == clinicDate.DayOfWeek)
            .OrderBy(s => s.StartTime)
            .ToList();

        if (schedulesForDay.Count == 0)
            return [];

        var dayStartUtc = ConvertClinicLocalToUtcSafe(clinicDate.ToDateTime(TimeOnly.MinValue), tz);
        var dayEndUtc = ConvertClinicLocalToUtcSafe(clinicDate.ToDateTime(TimeOnly.MaxValue), tz);

        var existingAppointments = await _db.Appointments.AsNoTracking()
            .Where(a => a.DoctorId == doctorId &&
                        a.Status != AppointmentStatus.Cancelled &&
                        a.Status != AppointmentStatus.NoShow &&
                        a.Status != AppointmentStatus.Rejected &&
                        a.StartAtUtc < dayEndUtc &&
                        a.EndAtUtc > dayStartUtc)
            .Select(a => new { a.StartAtUtc, a.EndAtUtc })
            .ToListAsync(ct);

        var timeOffs = await _db.DoctorTimeOffs.AsNoTracking()
            .Where(t => t.DoctorId == doctorId && t.IsApproved && t.StartAtUtc < dayEndUtc && t.EndAtUtc > dayStartUtc)
            .Select(t => new { t.StartAtUtc, t.EndAtUtc })
            .ToListAsync(ct);

        var now = _dateTime.UtcNow;
        var slots = new List<AvailableSlotDto>();
        int stepMinutes = Math.Min(slotDuration, settings.DefaultSlotMinutes);

        foreach (var sched in schedulesForDay)
        {
            var cursorLocal = clinicDate.ToDateTime(sched.StartTime);
            var endLocal = clinicDate.ToDateTime(sched.EndTime);

            while (cursorLocal.AddMinutes(slotDuration) <= endLocal)
            {
                var slotEndLocal = cursorLocal.AddMinutes(slotDuration);
                if (tz.IsInvalidTime(cursorLocal) || tz.IsInvalidTime(slotEndLocal))
                {
                    cursorLocal = cursorLocal.AddMinutes(stepMinutes);
                    continue;
                }

                var slotStartUtc = TimeZoneInfo.ConvertTimeToUtc(cursorLocal, tz);
                var slotEndUtc = TimeZoneInfo.ConvertTimeToUtc(slotEndLocal, tz);

                bool isFuture = slotStartUtc >= now;
                bool overlapsAppt = existingAppointments.Any(a => a.StartAtUtc < slotEndUtc && a.EndAtUtc > slotStartUtc);
                bool overlapsTimeOff = timeOffs.Any(t => t.StartAtUtc < slotEndUtc && t.EndAtUtc > slotStartUtc);

                if (isFuture && !overlapsAppt && !overlapsTimeOff)
                {
                    slots.Add(new AvailableSlotDto(slotStartUtc, slotEndUtc, sched.DefaultOperatoryId));
                }

                cursorLocal = cursorLocal.AddMinutes(stepMinutes);
            }
        }

        return slots;
    }

    private static DoctorDto MapDoctor(Doctor d) =>
        new(
            d.Id,
            d.UserId,
            d.DoctorCode,
            d.FullName,
            d.Specialization,
            d.LicenseNumber,
            d.Phone,
            d.ConsultationFee,
            d.ColorHex,
            d.IsActive,
            d.Schedules
                .OrderBy(s => s.DayOfWeek)
                .ThenBy(s => s.StartTime)
                .Select(s => new DoctorScheduleDto(
                    s.Id, s.DayOfWeek, s.StartTime, s.EndTime, s.DefaultOperatoryId, s.DefaultOperatory?.Name, s.IsActive))
                .ToList());

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private static DateTime ConvertClinicLocalToUtcSafe(DateTime localTime, TimeZoneInfo tz)
    {
        if (tz.IsInvalidTime(localTime))
            localTime = localTime.AddHours(1);
        return TimeZoneInfo.ConvertTimeToUtc(localTime, tz);
    }

    private bool IsPatientOnly() =>
        _currentUser.IsInRole(ClinicRoles.Patient) &&
        !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));
}
