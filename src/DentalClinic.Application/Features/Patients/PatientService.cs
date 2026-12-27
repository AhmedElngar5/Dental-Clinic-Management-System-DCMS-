using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Patients;

public sealed record PatientSummaryDto(
    int Id,
    string PatientCode,
    string FullName,
    DateOnly DateOfBirth,
    Gender Gender,
    string Phone,
    string? Email,
    bool HasMedicalAlerts,
    bool IsActive,
    DateTime CreatedAtUtc);

public sealed record PatientDetailDto(
    int Id,
    string PatientCode,
    string FirstName,
    string LastName,
    DateOnly DateOfBirth,
    Gender Gender,
    string Phone,
    string? AlternatePhone,
    string? Email,
    string? NationalId,
    string? Address,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    string? Allergies,
    string? ChronicConditions,
    string? MedicalNotes,
    bool HasMedicalAlerts,
    bool IsActive,
    byte[] RowVersion,
    DateTime CreatedAtUtc);

public sealed record CreatePatientRequest(
    string FirstName,
    string LastName,
    DateOnly DateOfBirth,
    Gender Gender,
    string Phone,
    string? AlternatePhone,
    string? Email,
    string? NationalId,
    string? Address,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    string? Allergies,
    string? ChronicConditions,
    string? MedicalNotes);

public sealed record UpdatePatientRequest(
    string FirstName,
    string LastName,
    DateOnly DateOfBirth,
    Gender Gender,
    string Phone,
    string? AlternatePhone,
    string? Email,
    string? NationalId,
    string? Address,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    string? Allergies,
    string? ChronicConditions,
    string? MedicalNotes,
    bool IsActive,
    byte[]? RowVersion);

public sealed record PatientAttachmentDto(
    int Id,
    int PatientId,
    int? MedicalRecordId,
    AttachmentCategory Category,
    string OriginalFileName,
    string ContentType,
    long FileSizeBytes,
    string? Notes,
    DateTime UploadedAtUtc);

public sealed record PatientOverviewDto(
    PatientDetailDto Patient,
    int TotalAppointments,
    int UpcomingAppointments,
    int CompletedVisits,
    int ActiveTreatmentPlans,
    decimal TotalBilledAmount,
    decimal TotalPaidAmount,
    decimal OutstandingBalance,
    IReadOnlyList<PatientOverviewAppointmentDto> RecentAppointments);

public sealed record PatientOverviewAppointmentDto(
    int Id,
    DateTime StartAtUtc,
    int DurationMinutes,
    string DoctorName,
    string VisitType,
    AppointmentStatus Status);

public sealed class CreatePatientRequestValidator : AbstractValidator<CreatePatientRequest>
{
    public CreatePatientRequestValidator()
    {
        RuleFor(x => x.FirstName).NotEmpty().MaximumLength(80);
        RuleFor(x => x.LastName).NotEmpty().MaximumLength(80);
        RuleFor(x => x.DateOfBirth).LessThanOrEqualTo(DateOnly.FromDateTime(DateTime.UtcNow));
        RuleFor(x => x.Gender).IsInEnum();
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(30)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").WithMessage("Phone number must contain 7 to 20 valid phone characters.");
        RuleFor(x => x.AlternatePhone)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").When(x => !string.IsNullOrWhiteSpace(x.AlternatePhone))
            .MaximumLength(30);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email)).MaximumLength(150);
        RuleFor(x => x.NationalId).MaximumLength(30);
        RuleFor(x => x.Address).MaximumLength(300);
        RuleFor(x => x.EmergencyContactName).MaximumLength(120);
        RuleFor(x => x.EmergencyContactPhone)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").When(x => !string.IsNullOrWhiteSpace(x.EmergencyContactPhone))
            .MaximumLength(30);
        RuleFor(x => x.Allergies).MaximumLength(500);
        RuleFor(x => x.ChronicConditions).MaximumLength(500);
        RuleFor(x => x.MedicalNotes).MaximumLength(1000);
    }
}

public sealed class UpdatePatientRequestValidator : AbstractValidator<UpdatePatientRequest>
{
    public UpdatePatientRequestValidator()
    {
        RuleFor(x => x.FirstName).NotEmpty().MaximumLength(80);
        RuleFor(x => x.LastName).NotEmpty().MaximumLength(80);
        RuleFor(x => x.DateOfBirth).LessThanOrEqualTo(DateOnly.FromDateTime(DateTime.UtcNow));
        RuleFor(x => x.Gender).IsInEnum();
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(30)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").WithMessage("Phone number must contain 7 to 20 valid phone characters.");
        RuleFor(x => x.AlternatePhone)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").When(x => !string.IsNullOrWhiteSpace(x.AlternatePhone))
            .MaximumLength(30);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email)).MaximumLength(150);
        RuleFor(x => x.NationalId).MaximumLength(30);
        RuleFor(x => x.Address).MaximumLength(300);
        RuleFor(x => x.EmergencyContactName).MaximumLength(120);
        RuleFor(x => x.EmergencyContactPhone)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").When(x => !string.IsNullOrWhiteSpace(x.EmergencyContactPhone))
            .MaximumLength(30);
        RuleFor(x => x.Allergies).MaximumLength(500);
        RuleFor(x => x.ChronicConditions).MaximumLength(500);
        RuleFor(x => x.MedicalNotes).MaximumLength(1000);
    }
}

public interface IPatientService
{
    Task<PagedResult<PatientSummaryDto>> SearchAsync(PagedQuery query, Gender? gender, bool? isActive, bool? hasAlerts, CancellationToken ct = default);
    Task<PatientDetailDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<PatientOverviewDto> GetOverviewAsync(int id, CancellationToken ct = default);
    Task<PatientDetailDto> CreateAsync(CreatePatientRequest request, CancellationToken ct = default);
    Task<PatientDetailDto> UpdateAsync(int id, UpdatePatientRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<PatientAttachmentDto>> ListAttachmentsAsync(int patientId, CancellationToken ct = default);
    Task<PatientAttachmentDto> UploadAttachmentAsync(int patientId, AttachmentCategory category, int? medicalRecordId, string? notes, string fileName, string contentType, Stream stream, long length, CancellationToken ct = default);
    Task<(Stream Content, string ContentType, string FileName)> DownloadAttachmentAsync(int patientId, int attachmentId, CancellationToken ct = default);
    Task DeleteAttachmentAsync(int patientId, int attachmentId, CancellationToken ct = default);
}

public class PatientService : IPatientService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IFileStorageService _fileStorage;
    private readonly IAuditService _audit;
    private readonly IValidator<CreatePatientRequest> _createValidator;
    private readonly IValidator<UpdatePatientRequest> _updateValidator;

    public PatientService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IFileStorageService fileStorage,
        IAuditService audit,
        IValidator<CreatePatientRequest> createValidator,
        IValidator<UpdatePatientRequest> updateValidator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _fileStorage = fileStorage;
        _audit = audit;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
    }

    public async Task<PagedResult<PatientSummaryDto>> SearchAsync(
        PagedQuery query,
        Gender? gender,
        bool? isActive,
        bool? hasAlerts,
        CancellationToken ct = default)
    {
        var q = _db.Patients.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(p =>
                p.FirstName.ToLower().Contains(s) ||
                p.LastName.ToLower().Contains(s) ||
                (p.FirstName + " " + p.LastName).ToLower().Contains(s) ||
                p.PatientCode.ToLower().Contains(s) ||
                p.Phone.Contains(s));
        }

        bool canSeeClinicalAlertFlag = !_currentUser.IsInRole(ClinicRoles.Accountant) || _currentUser.IsInRole(ClinicRoles.Admin);

        if (gender.HasValue) q = q.Where(p => p.Gender == gender.Value);
        if (isActive.HasValue) q = q.Where(p => p.IsActive == isActive.Value);
        if (hasAlerts == true && canSeeClinicalAlertFlag)
            q = q.Where(p => (p.Allergies != null && p.Allergies != "") || (p.ChronicConditions != null && p.ChronicConditions != ""));

        q = query.SortBy?.ToLowerInvariant() switch
        {
            "name" => query.SortDescending ? q.OrderByDescending(p => p.LastName).ThenByDescending(p => p.FirstName) : q.OrderBy(p => p.LastName).ThenBy(p => p.FirstName),
            "code" => query.SortDescending ? q.OrderByDescending(p => p.PatientCode) : q.OrderBy(p => p.PatientCode),
            _ => query.SortDescending ? q.OrderBy(p => p.CreatedAtUtc) : q.OrderByDescending(p => p.CreatedAtUtc)
        };

        return await q
            .Select(p => new PatientSummaryDto(
                p.Id,
                p.PatientCode,
                p.LastName == "-" || p.LastName == "" ? p.FirstName : p.FirstName + " " + p.LastName,
                p.DateOfBirth,
                p.Gender,
                p.Phone,
                p.Email,
                canSeeClinicalAlertFlag && ((p.Allergies != null && p.Allergies != "") || (p.ChronicConditions != null && p.ChronicConditions != "")),
                p.IsActive,
                p.CreatedAtUtc))
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);
    }

    public async Task<PatientDetailDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(id);
        var p = await _db.Patients.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new NotFoundException(nameof(Patient), id);

        return MapDetailDto(p);
    }

    public async Task<PatientOverviewDto> GetOverviewAsync(int id, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(id);
        var patient = await _db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundException(nameof(Patient), id);

        var now = _dateTime.UtcNow;
        var apptStats = await _db.Appointments.AsNoTracking()
            .Where(a => a.PatientId == id)
            .GroupBy(_ => 1)
            .Select(g => new
            {
                Total = g.Count(),
                Upcoming = g.Count(a => a.StartAtUtc >= now &&
                    (a.Status == AppointmentStatus.Scheduled || a.Status == AppointmentStatus.Confirmed)),
                Completed = g.Count(a => a.Status == AppointmentStatus.Completed)
            })
            .FirstOrDefaultAsync(ct);

        var totalAppts = apptStats?.Total ?? 0;
        var upcomingAppts = apptStats?.Upcoming ?? 0;
        var completedVisits = apptStats?.Completed ?? 0;

        var activePlans = await _db.TreatmentPlans.CountAsync(tp =>
            tp.PatientId == id &&
            tp.Status != TreatmentPlanStatus.Completed &&
            tp.Status != TreatmentPlanStatus.Cancelled, ct);

        var invoiceTotals = await _db.Invoices.AsNoTracking()
            .Where(i => i.PatientId == id && i.Status != InvoiceStatus.Voided && i.Status != InvoiceStatus.Draft)
            .GroupBy(_ => 1)
            .Select(g => new { Billed = g.Sum(x => x.TotalAmount), Paid = g.Sum(x => x.PaidAmount) })
            .FirstOrDefaultAsync(ct);

        decimal billed = invoiceTotals?.Billed ?? 0m;
        decimal paid = invoiceTotals?.Paid ?? 0m;

        var recentAppts = await _db.Appointments.AsNoTracking()
            .Where(a => a.PatientId == id)
            .OrderByDescending(a => a.StartAtUtc)
            .Take(8)
            .Select(a => new PatientOverviewAppointmentDto(
                a.Id, a.StartAtUtc, a.DurationMinutes, a.Doctor.FullName, a.VisitType, a.Status))
            .ToListAsync(ct);

        return new PatientOverviewDto(
            MapDetailDto(patient),
            totalAppts,
            upcomingAppts,
            completedVisits,
            activePlans,
            billed,
            paid,
            Math.Max(0m, billed - paid),
            recentAppts);
    }

    public async Task<PatientDetailDto> CreateAsync(CreatePatientRequest request, CancellationToken ct = default)
    {
        await _createValidator.EnsureValidAsync(request, ct);

        var nationalId = string.IsNullOrWhiteSpace(request.NationalId) ? null : request.NationalId.Trim();
        if (nationalId is not null && await _db.Patients.AnyAsync(p => p.NationalId == nationalId, ct))
            throw new ConflictException($"A patient with National ID '{nationalId}' already exists.");

        var entity = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_CodeGen_Patient", innerCt);
            var nextNum = (await _db.Patients.MaxAsync(p => (int?)p.Id, innerCt) ?? 0) + 1;
            var created = new Patient
            {
                PatientCode = $"PAT-{nextNum:D4}",
                FirstName = request.FirstName.Trim(),
                LastName = request.LastName.Trim(),
                DateOfBirth = request.DateOfBirth,
                Gender = request.Gender,
                Phone = request.Phone.Trim(),
                AlternatePhone = request.AlternatePhone?.Trim(),
                Email = request.Email?.Trim(),
                NationalId = nationalId,
                Address = request.Address?.Trim(),
                EmergencyContactName = request.EmergencyContactName?.Trim(),
                EmergencyContactPhone = request.EmergencyContactPhone?.Trim(),
                Allergies = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Doctor)
                    ? NormalizeAlertField(request.Allergies)
                    : null,
                ChronicConditions = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Doctor)
                    ? NormalizeAlertField(request.ChronicConditions)
                    : null,
                MedicalNotes = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Doctor)
                    ? NormalizeOptionalField(request.MedicalNotes)
                    : null,
                IsActive = true
            };

            _db.Patients.Add(created);
            await _db.SaveChangesAsync(innerCt);
            return created;
        }, ct);

        await _audit.LogAsync("PatientCreated", nameof(Patient), entity.Id.ToString(), null, new { entity.PatientCode }, ct: ct);

        return MapDetailDto(entity);
    }

    public async Task<PatientDetailDto> UpdateAsync(int id, UpdatePatientRequest request, CancellationToken ct = default)
    {
        EnsurePatientSelfAccess(id);
        await _updateValidator.EnsureValidAsync(request, ct);

        var entity = await _db.Patients.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundException(nameof(Patient), id);

        if (request.RowVersion is { Length: > 0 } && !entity.RowVersion.SequenceEqual(request.RowVersion))
            throw new ConflictException("Patient record was modified by another user. Refresh and try again.");

        bool isAdmin = _currentUser.IsInRole(ClinicRoles.Admin);
        bool isDoctor = _currentUser.IsInRole(ClinicRoles.Doctor);
        bool isReceptionist = _currentUser.IsInRole(ClinicRoles.Receptionist);
        bool isPatientOnly = _currentUser.IsInRole(ClinicRoles.Patient) && !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));
        bool isDoctorOnly = isDoctor && !isAdmin && !isReceptionist;

        if (!isDoctorOnly)
        {
            var nationalId = string.IsNullOrWhiteSpace(request.NationalId) ? null : request.NationalId.Trim();
            if (!isPatientOnly && nationalId is not null && await _db.Patients.AnyAsync(p => p.Id != id && p.NationalId == nationalId, ct))
                throw new ConflictException($"Another patient already has National ID '{nationalId}'.");

            entity.FirstName = request.FirstName.Trim();
            entity.LastName = request.LastName.Trim();
            entity.Phone = request.Phone.Trim();
            entity.AlternatePhone = request.AlternatePhone?.Trim();
            entity.Address = request.Address?.Trim();
            entity.EmergencyContactName = request.EmergencyContactName?.Trim();
            entity.EmergencyContactPhone = request.EmergencyContactPhone?.Trim();

            // Patients cannot self-modify identity-bound fields (NationalId, Login Email, DateOfBirth, Gender)
            if (!isPatientOnly)
            {
                entity.DateOfBirth = request.DateOfBirth;
                entity.Gender = request.Gender;
                entity.Email = request.Email?.Trim();
                entity.NationalId = nationalId;
            }
        }

        if (isAdmin)
        {
            entity.IsActive = request.IsActive;
        }

        // Only Doctors or Admin can update clinical allergy/chronic medical alerts; Receptionists & Patients cannot
        if (isDoctor || isAdmin)
        {
            entity.Allergies = NormalizeAlertField(request.Allergies);
            entity.ChronicConditions = NormalizeAlertField(request.ChronicConditions);
            entity.MedicalNotes = NormalizeOptionalField(request.MedicalNotes);
        }

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("Patient record was concurrently modified. Please refresh and retry.");
        }

        await _audit.LogAsync("PatientUpdated", nameof(Patient), entity.Id.ToString(), ct: ct);
        return MapDetailDto(entity);
    }

    public async Task<IReadOnlyList<PatientAttachmentDto>> ListAttachmentsAsync(int patientId, CancellationToken ct = default)
    {
        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        bool onlyAdministrative = IsReceptionistOnly();
        var q = _db.PatientAttachments.AsNoTracking()
            .Where(a => a.PatientId == patientId && !a.IsDeleted);

        if (onlyAdministrative)
        {
            q = q.Where(a => a.Category == AttachmentCategory.ConsentForm || a.Category == AttachmentCategory.IdDocument);
        }

        return await q
            .OrderByDescending(a => a.UploadedAtUtc)
            .Select(a => new PatientAttachmentDto(
                a.Id, a.PatientId, a.MedicalRecordId, a.Category,
                a.OriginalFileName, a.ContentType, a.FileSizeBytes, a.Notes, a.UploadedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<PatientAttachmentDto> UploadAttachmentAsync(
        int patientId,
        AttachmentCategory category,
        int? medicalRecordId,
        string? notes,
        string fileName,
        string contentType,
        Stream stream,
        long length,
        CancellationToken ct = default)
    {
        if (!Enum.IsDefined(category))
            throw new ValidationAppException("category", "Invalid attachment category.");

        if (notes is { Length: > 500 })
            throw new ValidationAppException("notes", "Attachment notes cannot exceed 500 characters.");

        if (!await _db.Patients.AnyAsync(p => p.Id == patientId, ct))
            throw new NotFoundException(nameof(Patient), patientId);

        if (IsReceptionistOnly() && category is not (AttachmentCategory.ConsentForm or AttachmentCategory.IdDocument))
            throw new ForbiddenException("Receptionists may only upload Consent Forms or ID Documents.");

        if (medicalRecordId.HasValue)
        {
            var mrExists = await _db.MedicalRecords.AnyAsync(m => m.Id == medicalRecordId.Value && m.PatientId == patientId, ct);
            if (!mrExists)
                throw new NotFoundException("MedicalRecord", medicalRecordId.Value);
        }

        // Enforce per-patient attachment quota (100 MB total / 100 active files)
        const long maxPatientTotalBytes = 100L * 1024 * 1024;
        var existingStats = await _db.PatientAttachments.AsNoTracking()
            .Where(a => a.PatientId == patientId && !a.IsDeleted)
            .GroupBy(_ => 1)
            .Select(g => new { Count = g.Count(), Bytes = g.Sum(x => x.FileSizeBytes) })
            .FirstOrDefaultAsync(ct);
        if (existingStats is not null && (existingStats.Count >= 100 || existingStats.Bytes + length > maxPatientTotalBytes))
            throw new ValidationAppException("file", "Patient attachment storage quota exceeded (max 100 files / 100 MB).");

        var stored = await _fileStorage.SaveValidatedPatientFileAsync(patientId, fileName, contentType, stream, length, ct);

        var entity = new PatientAttachment
        {
            PatientId = patientId,
            MedicalRecordId = medicalRecordId,
            UploadedByUserId = _currentUser.UserIdRequired,
            Category = category,
            OriginalFileName = stored.SanitizedOriginalName,
            StoredFileName = stored.StoredFileName,
            ContentType = stored.ContentType,
            FileSizeBytes = stored.FileSizeBytes,
            Notes = notes?.Trim(),
            UploadedAtUtc = _dateTime.UtcNow
        };

        _db.PatientAttachments.Add(entity);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            await _fileStorage.DeleteIfExistsAsync(patientId, stored.StoredFileName, CancellationToken.None);
            throw;
        }
        await _audit.LogAsync("PatientAttachmentUploaded", nameof(PatientAttachment), entity.Id.ToString(), null, new { patientId, category, stored.FileSizeBytes }, ct: ct);

        return new PatientAttachmentDto(
            entity.Id, entity.PatientId, entity.MedicalRecordId, entity.Category,
            entity.OriginalFileName, entity.ContentType, entity.FileSizeBytes, entity.Notes, entity.UploadedAtUtc);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> DownloadAttachmentAsync(
        int patientId,
        int attachmentId,
        CancellationToken ct = default)
    {
        var att = await _db.PatientAttachments.AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.PatientId == patientId && !a.IsDeleted, ct)
            ?? throw new NotFoundException(nameof(PatientAttachment), attachmentId);

        if (IsReceptionistOnly() && att.Category is not (AttachmentCategory.ConsentForm or AttachmentCategory.IdDocument))
            throw new ForbiddenException("Receptionists are not authorized to access clinical X-rays or medical reports.");

        var stream = await _fileStorage.OpenReadAsync(patientId, att.StoredFileName, ct);
        await _audit.LogAsync("PatientAttachmentDownloaded", nameof(PatientAttachment), att.Id.ToString(), ct: ct);
        return (stream, att.ContentType, att.OriginalFileName);
    }

    public async Task DeleteAttachmentAsync(int patientId, int attachmentId, CancellationToken ct = default)
    {
        var att = await _db.PatientAttachments
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.PatientId == patientId && !a.IsDeleted, ct)
            ?? throw new NotFoundException(nameof(PatientAttachment), attachmentId);

        if (!_currentUser.IsInRole(ClinicRoles.Admin) && att.UploadedByUserId != _currentUser.UserIdRequired)
            throw new ForbiddenException("Only Admin or the uploading Doctor may remove this attachment.");

        att.IsDeleted = true;
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("PatientAttachmentDeleted", nameof(PatientAttachment), att.Id.ToString(), ct: ct);
    }

    private bool IsReceptionistOnly() =>
        _currentUser.IsInRole(ClinicRoles.Receptionist) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Doctor);

    private void EnsurePatientSelfAccess(int targetPatientId)
    {
        bool isPatientOnly =
            _currentUser.IsInRole(ClinicRoles.Patient) &&
            !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));
        if (isPatientOnly && _currentUser.PatientId != targetPatientId)
            throw new ForbiddenException("Patients may only access their own profile and records.");
    }

    private static string? NormalizeOptionalField(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? NormalizeAlertField(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        if (trimmed.Equals("none", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("n/a", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("nil", StringComparison.OrdinalIgnoreCase)
            || trimmed == "-")
            return null;
        return trimmed;
    }

    private PatientDetailDto MapDetailDto(Patient p)
    {
        bool isAdminOrDoctor = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Doctor);
        bool isReceptionist = _currentUser.IsInRole(ClinicRoles.Receptionist);
        bool isAccountantOnly = _currentUser.IsInRole(ClinicRoles.Accountant) && !isAdminOrDoctor && !isReceptionist;
        bool isOwnPatient = _currentUser.IsInRole(ClinicRoles.Patient) &&
                            !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r)) &&
                            _currentUser.PatientId == p.Id;

        // Accountants never receive clinical alerts, notes, or non-billing PII (NationalId / emergency contacts).
        // Patients viewing their own profile DO see their own Allergies / ChronicConditions / HasMedicalAlerts safety banner.
        string? allergies = (isAdminOrDoctor || isReceptionist || isOwnPatient) ? p.Allergies : null;
        string? chronic = (isAdminOrDoctor || isReceptionist || isOwnPatient) ? p.ChronicConditions : null;
        string? medicalNotes = isAdminOrDoctor ? p.MedicalNotes : null;

        return new PatientDetailDto(
            p.Id,
            p.PatientCode,
            p.FirstName,
            p.LastName,
            p.DateOfBirth,
            p.Gender,
            p.Phone,
            isAccountantOnly ? null : p.AlternatePhone,
            p.Email,
            isAccountantOnly ? null : p.NationalId,
            p.Address,
            isAccountantOnly ? null : p.EmergencyContactName,
            isAccountantOnly ? null : p.EmergencyContactPhone,
            allergies,
            chronic,
            medicalNotes,
            (isAdminOrDoctor || isReceptionist || isOwnPatient) && p.HasMedicalAlerts,
            p.IsActive,
            p.RowVersion,
            p.CreatedAtUtc);
    }
}
