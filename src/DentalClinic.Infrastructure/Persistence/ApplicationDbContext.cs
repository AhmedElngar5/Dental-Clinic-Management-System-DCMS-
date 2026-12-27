using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Common;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Exceptions;
using DentalClinic.Infrastructure.Identity;
using DentalClinic.Infrastructure.Security;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Infrastructure.Persistence;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser, ApplicationRole, int>, IApplicationDbContext
{
    private readonly IDateTimeProvider _dateTime;
    private readonly IFieldEncryptor? _fieldEncryptor;

    internal string EncryptionKeyFingerprint => _fieldEncryptor?.KeyFingerprint ?? "none";

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options,
        IDateTimeProvider dateTime,
        IFieldEncryptor? fieldEncryptor = null)
        : base(options)
    {
        _dateTime = dateTime;
        _fieldEncryptor = fieldEncryptor;
    }

    public DbSet<ClinicSettings> ClinicSettings => Set<ClinicSettings>();
    public DbSet<Operatory> Operatories => Set<Operatory>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Doctor> Doctors => Set<Doctor>();
    public DbSet<DoctorSchedule> DoctorSchedules => Set<DoctorSchedule>();
    public DbSet<DoctorTimeOff> DoctorTimeOffs => Set<DoctorTimeOff>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<PatientAttachment> PatientAttachments => Set<PatientAttachment>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<ToothCatalog> ToothCatalog => Set<ToothCatalog>();
    public DbSet<MedicalRecord> MedicalRecords => Set<MedicalRecord>();
    public DbSet<MedicalRecordAddendum> MedicalRecordAddenda => Set<MedicalRecordAddendum>();
    public DbSet<Diagnosis> Diagnoses => Set<Diagnosis>();
    public DbSet<ToothCondition> ToothConditions => Set<ToothCondition>();
    public DbSet<Prescription> Prescriptions => Set<Prescription>();
    public DbSet<PrescriptionItem> PrescriptionItems => Set<PrescriptionItem>();
    public DbSet<Procedure> Procedures => Set<Procedure>();
    public DbSet<TreatmentPlan> TreatmentPlans => Set<TreatmentPlan>();
    public DbSet<TreatmentItem> TreatmentItems => Set<TreatmentItem>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<InvoiceItem> InvoiceItems => Set<InvoiceItem>();
    public DbSet<Payment> Payments => Set<Payment>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);

        // Exclude soft-deleted attachments by default across all EF Core queries (DCMS-080 / DB-017)
        builder.Entity<PatientAttachment>().HasQueryFilter(a => !a.IsDeleted);

        if (_fieldEncryptor is not null)
        {
            var enc = new EncryptedStringConverter(_fieldEncryptor);
            var encNull = new NullableEncryptedStringConverter(_fieldEncryptor);

            builder.Entity<Patient>(e =>
            {
                e.Property(x => x.Allergies).HasConversion(encNull);
                e.Property(x => x.ChronicConditions).HasConversion(encNull);
                e.Property(x => x.MedicalNotes).HasConversion(encNull);
            });

            builder.Entity<MedicalRecord>(e =>
            {
                e.Property(x => x.ChiefComplaint).HasConversion(enc);
                e.Property(x => x.MedicalHistoryUpdate).HasConversion(encNull);
                e.Property(x => x.ExaminationFindings).HasConversion(enc);
                e.Property(x => x.ClinicalNotes).HasConversion(encNull);
            });

            builder.Entity<MedicalRecordAddendum>(e =>
            {
                e.Property(x => x.AddendumNote).HasConversion(enc);
            });

            builder.Entity<Diagnosis>(e =>
            {
                e.Property(x => x.Description).HasConversion(enc);
            });

            builder.Entity<ToothCondition>(e =>
            {
                e.Property(x => x.Notes).HasConversion(encNull);
            });

            builder.Entity<Prescription>(e =>
            {
                e.Property(x => x.Notes).HasConversion(encNull);
            });
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        var now = _dateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries<AuditableEntity>())
        {
            if (entry.State == EntityState.Added)
                entry.Entity.CreatedAtUtc = now;
            else if (entry.State == EntityState.Modified)
                entry.Entity.UpdatedAtUtc = now;
        }

        return base.SaveChangesAsync(ct);
    }

    public async Task<TResult> ExecuteInTransactionAsync<TResult>(
        Func<CancellationToken, Task<TResult>> operation,
        CancellationToken ct = default)
    {
        if (Database.CurrentTransaction is not null)
            return await operation(ct);

        // Execution-strategy wrapper keeps user-initiated transactions compatible with EnableRetryOnFailure (DCMS-084 / DB-021)
        var strategy = Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await Database.BeginTransactionAsync(ct);
            try
            {
                var result = await operation(ct);
                await transaction.CommitAsync(ct);
                return result;
            }
            catch
            {
                await transaction.RollbackAsync(ct);
                throw;
            }
        });
    }

    public async Task AcquireBookingLockAsync(int doctorId, int? operatoryId, CancellationToken ct = default)
    {
        if (!Database.IsSqlServer())
            return;

        await AcquireAppLockAsync($"DCMS_DoctorBooking_{doctorId}", 5000, "The requested schedule slot is currently locked by another booking request. Please try again.", ct);
        if (operatoryId.HasValue)
        {
            await AcquireAppLockAsync($"DCMS_OperatoryBooking_{operatoryId.Value}", 5000, "The requested schedule slot is currently locked by another booking request. Please try again.", ct);
        }
    }

    public async Task AcquireNamedLockAsync(string resourceName, CancellationToken ct = default)
    {
        if (!Database.IsSqlServer())
            return;

        await AcquireAppLockAsync(resourceName, 5000, "The requested schedule slot is currently locked by another booking request. Please try again.", ct);
    }

    internal async Task AcquireAppLockAsync(string resourceName, int timeoutMs, string conflictMessage, CancellationToken ct)
    {
        var resultParam = new Microsoft.Data.SqlClient.SqlParameter
        {
            ParameterName = "@Result",
            SqlDbType = System.Data.SqlDbType.Int,
            Direction = System.Data.ParameterDirection.Output
        };

        var resourceParam = new Microsoft.Data.SqlClient.SqlParameter("@Resource", System.Data.SqlDbType.NVarChar, 255)
        {
            Value = resourceName
        };

        var timeoutParam = new Microsoft.Data.SqlClient.SqlParameter("@LockTimeout", System.Data.SqlDbType.Int)
        {
            Value = timeoutMs
        };

        await Database.ExecuteSqlRawAsync(
            "EXEC @Result = sp_getapplock @Resource = @Resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = @LockTimeout;",
            [resultParam, resourceParam, timeoutParam],
            ct);

        var code = (int)(resultParam.Value ?? -999);
        if (code < 0)
        {
            throw new ConflictException(conflictMessage);
        }
    }
}

internal sealed class UtcDateTimeConverter : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>
{
    public UtcDateTimeConverter() : base(
        v => ToUtc(v),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc))
    { }

    // Convert Local timestamps via ToUniversalTime() instead of relabeling wall-clock time as UTC (DCMS-085 / DB-022)
    internal static DateTime ToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };
}

internal sealed class NullableUtcDateTimeConverter : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime?, DateTime?>
{
    public NullableUtcDateTimeConverter() : base(
        v => v.HasValue ? UtcDateTimeConverter.ToUtc(v.Value) : null,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : null)
    { }
}
