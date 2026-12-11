using DentalClinic.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Interfaces;

public interface IApplicationDbContext
{
    DbSet<ClinicSettings> ClinicSettings { get; }
    DbSet<Operatory> Operatories { get; }
    DbSet<Employee> Employees { get; }
    DbSet<Doctor> Doctors { get; }
    DbSet<DoctorSchedule> DoctorSchedules { get; }
    DbSet<DoctorTimeOff> DoctorTimeOffs { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<AuditLog> AuditLogs { get; }

    DbSet<Patient> Patients { get; }
    DbSet<PatientAttachment> PatientAttachments { get; }

    DbSet<Appointment> Appointments { get; }

    DbSet<ToothCatalog> ToothCatalog { get; }
    DbSet<MedicalRecord> MedicalRecords { get; }
    DbSet<MedicalRecordAddendum> MedicalRecordAddenda { get; }
    DbSet<Diagnosis> Diagnoses { get; }
    DbSet<ToothCondition> ToothConditions { get; }
    DbSet<Prescription> Prescriptions { get; }
    DbSet<PrescriptionItem> PrescriptionItems { get; }

    DbSet<Procedure> Procedures { get; }
    DbSet<TreatmentPlan> TreatmentPlans { get; }
    DbSet<TreatmentItem> TreatmentItems { get; }

    DbSet<Invoice> Invoices { get; }
    DbSet<InvoiceItem> InvoiceItems { get; }
    DbSet<Payment> Payments { get; }

    Task<int> SaveChangesAsync(CancellationToken ct = default);
    Task<TResult> ExecuteInTransactionAsync<TResult>(
        Func<CancellationToken, Task<TResult>> operation,
        CancellationToken ct = default);
    Task AcquireBookingLockAsync(int doctorId, int? operatoryId, CancellationToken ct = default);
    Task AcquireNamedLockAsync(string resourceName, CancellationToken ct = default);
}

public interface ICurrentUserService
{
    int? UserId { get; }
    int UserIdRequired { get; }
    string? Email { get; }
    int? DoctorId { get; }
    int? PatientId { get; }
    IReadOnlyCollection<string> Roles { get; }
    bool IsInRole(string role);
    string? IpAddress { get; }
    string? CorrelationId { get; }
}

public interface IDateTimeProvider
{
    DateTime UtcNow { get; }
}

public interface IAuditService
{
    Task LogAsync(
        string action,
        string entityName,
        string? entityId,
        object? oldValues = null,
        object? newValues = null,
        int? actorUserId = null,
        CancellationToken ct = default);
}

public sealed record IdentityUserSummary(
    int Id,
    string Email,
    string FullName,
    bool IsActive,
    IReadOnlyList<string> Roles,
    int? DoctorId,
    DateTime CreatedAtUtc,
    [property: System.Text.Json.Serialization.JsonIgnore] string? SecurityStamp = null,
    int? PatientId = null);

public interface IIdentityService
{
    Task<(bool Succeeded, IdentityUserSummary? User, string? Error)> ValidateCredentialsAsync(string email, string password, CancellationToken ct = default);
    Task<IdentityUserSummary?> GetUserByIdAsync(int userId, CancellationToken ct = default);
    Task<IReadOnlyList<IdentityUserSummary>> ListUsersAsync(string? search, string? role, bool? isActive, CancellationToken ct = default);
    Task<IdentityUserSummary> CreateUserAsync(string email, string fullName, string password, IEnumerable<string> roles, CancellationToken ct = default);
    Task SetUserActiveAsync(int userId, bool isActive, CancellationToken ct = default);
    Task UpdateUserRolesAsync(int userId, IEnumerable<string> roles, CancellationToken ct = default);
    Task ChangeOwnPasswordAsync(int userId, string currentPassword, string newPassword, CancellationToken ct = default);
    Task AdminResetPasswordAsync(int userId, string newPassword, CancellationToken ct = default);
    Task<bool> UserExistsInRoleAsync(int userId, string role, CancellationToken ct = default);
    Task<int> CountActiveUsersInRoleAsync(string role, CancellationToken ct = default);
    Task DeleteUserAsync(int userId, CancellationToken ct = default);
}

public interface IJwtTokenService
{
    (string AccessToken, DateTime ExpiresAtUtc) GenerateAccessToken(IdentityUserSummary user);
    string GenerateOpaqueRefreshToken();
    string HashToken(string rawToken);
    int RefreshTokenDays { get; }
}

public sealed record StoredFileResult(
    string StoredFileName,
    string SanitizedOriginalName,
    string ContentType,
    long FileSizeBytes);

public interface IFileStorageService
{
    Task<StoredFileResult> SaveValidatedPatientFileAsync(
        int patientId,
        string originalFileName,
        string declaredContentType,
        Stream contentStream,
        long length,
        CancellationToken ct = default);

    Task<Stream> OpenReadAsync(int patientId, string storedFileName, CancellationToken ct = default);
    Task DeleteIfExistsAsync(int patientId, string storedFileName, CancellationToken ct = default);
}
