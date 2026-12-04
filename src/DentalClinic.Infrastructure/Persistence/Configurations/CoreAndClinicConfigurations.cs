using DentalClinic.Domain.Entities;
using DentalClinic.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DentalClinic.Infrastructure.Persistence.Configurations;

public class ClinicSettingsConfiguration : IEntityTypeConfiguration<ClinicSettings>
{
    public void Configure(EntityTypeBuilder<ClinicSettings> builder)
    {
        builder.ToTable("ClinicSettings", t =>
        {
            t.HasCheckConstraint("CK_ClinicSettings_SlotMinutes", "[DefaultSlotMinutes] > 0 AND [DefaultSlotMinutes] <= 120");
            t.HasCheckConstraint("CK_ClinicSettings_TaxRate", "[DefaultTaxRatePercent] >= 0 AND [DefaultTaxRatePercent] <= 100");
        });
        builder.Property(x => x.ClinicName).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Email).HasMaxLength(150);
        builder.Property(x => x.Address).HasMaxLength(300).IsRequired();
        builder.Property(x => x.TaxRegistrationNumber).HasMaxLength(50);
        builder.Property(x => x.TimeZoneId).HasMaxLength(64).IsRequired();
        builder.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
        builder.Property(x => x.DefaultTaxRatePercent).HasPrecision(5, 2);
    }
}

public class OperatoryConfiguration : IEntityTypeConfiguration<Operatory>
{
    public void Configure(EntityTypeBuilder<Operatory> builder)
    {
        builder.ToTable("Operatories");
        builder.Property(x => x.Name).HasMaxLength(60).IsRequired();
        builder.Property(x => x.RoomCode).HasMaxLength(20).IsRequired();
        builder.HasIndex(x => x.Name).IsUnique();
        builder.HasIndex(x => x.RoomCode).IsUnique();

        builder.HasOne(x => x.ClinicSettings)
            .WithMany(c => c.Operatories)
            .HasForeignKey(x => x.ClinicSettingsId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class EmployeeConfiguration : IEntityTypeConfiguration<Employee>
{
    public void Configure(EntityTypeBuilder<Employee> builder)
    {
        builder.ToTable("Employees", t =>
            t.HasCheckConstraint("CK_Employees_BaseSalary", "[BaseSalary] >= 0"));
        builder.Property(x => x.EmployeeCode).HasMaxLength(20).IsRequired();
        builder.Property(x => x.FullName).HasMaxLength(150).IsRequired();
        builder.Property(x => x.JobTitle).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Email).HasMaxLength(150);
        builder.Property(x => x.BaseSalary).HasPrecision(18, 2);

        builder.HasIndex(x => x.EmployeeCode).IsUnique();
        builder.HasIndex(x => x.UserId).IsUnique().HasFilter("[UserId] IS NOT NULL");

        builder.HasOne<ApplicationUser>()
            .WithOne()
            .HasForeignKey<Employee>(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class DoctorConfiguration : IEntityTypeConfiguration<Doctor>
{
    public void Configure(EntityTypeBuilder<Doctor> builder)
    {
        builder.ToTable("Doctors", t =>
            t.HasCheckConstraint("CK_Doctors_ConsultationFee", "[ConsultationFee] >= 0"));
        builder.Property(x => x.DoctorCode).HasMaxLength(20).IsRequired();
        builder.Property(x => x.FullName).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Specialization).HasMaxLength(100).IsRequired();
        builder.Property(x => x.LicenseNumber).HasMaxLength(50).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        builder.Property(x => x.ConsultationFee).HasPrecision(18, 2);
        builder.Property(x => x.ColorHex).HasMaxLength(10).IsRequired();

        builder.HasIndex(x => x.UserId).IsUnique();
        builder.HasIndex(x => x.DoctorCode).IsUnique();
        builder.HasIndex(x => x.LicenseNumber).IsUnique();

        builder.HasOne<ApplicationUser>()
            .WithOne()
            .HasForeignKey<Doctor>(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class DoctorScheduleConfiguration : IEntityTypeConfiguration<DoctorSchedule>
{
    public void Configure(EntityTypeBuilder<DoctorSchedule> builder)
    {
        builder.ToTable("DoctorSchedules", t =>
        {
            t.HasCheckConstraint("CK_DoctorSchedules_DayOfWeek", "[DayOfWeek] BETWEEN 0 AND 6");
            t.HasCheckConstraint("CK_DoctorSchedules_TimeOrder", "[EndTime] > [StartTime]");
        });

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.Schedules)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.DefaultOperatory)
            .WithMany()
            .HasForeignKey(x => x.DefaultOperatoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => new { x.DoctorId, x.DayOfWeek });
    }
}

public class DoctorTimeOffConfiguration : IEntityTypeConfiguration<DoctorTimeOff>
{
    public void Configure(EntityTypeBuilder<DoctorTimeOff> builder)
    {
        builder.ToTable("DoctorTimeOffs", t =>
            t.HasCheckConstraint("CK_DoctorTimeOffs_Range", "[EndAtUtc] > [StartAtUtc]"));
        builder.Property(x => x.Reason).HasMaxLength(250).IsRequired();

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.TimeOffs)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(x => new { x.DoctorId, x.StartAtUtc, x.EndAtUtc });
    }
}

public class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("RefreshTokens");
        builder.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
        builder.Property(x => x.CreatedByIp).HasMaxLength(45);
        builder.Property(x => x.ReplacedByTokenHash).HasMaxLength(128);

        builder.HasIndex(x => x.TokenHash).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.TokenFamilyId });

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.ToTable("AuditLogs");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Action).HasMaxLength(60).IsRequired();
        builder.Property(x => x.EntityName).HasMaxLength(80).IsRequired();
        builder.Property(x => x.EntityId).HasMaxLength(64);
        builder.Property(x => x.IpAddress).HasMaxLength(45);
        builder.Property(x => x.CorrelationId).HasMaxLength(64);

        builder.HasIndex(x => x.TimestampUtc).IsDescending();
        builder.HasIndex(x => new { x.EntityName, x.EntityId });

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
