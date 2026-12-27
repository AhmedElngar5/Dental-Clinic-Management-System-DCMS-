using DentalClinic.Domain.Entities;
using DentalClinic.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DentalClinic.Infrastructure.Persistence.Configurations;

public class PatientConfiguration : IEntityTypeConfiguration<Patient>
{
    public void Configure(EntityTypeBuilder<Patient> builder)
    {
        builder.ToTable("Patients");
        builder.Property(x => x.PatientCode).HasMaxLength(20).IsRequired();
        builder.Property(x => x.FirstName).HasMaxLength(80).IsRequired();
        builder.Property(x => x.LastName).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        builder.Property(x => x.AlternatePhone).HasMaxLength(30);
        builder.Property(x => x.Email).HasMaxLength(150);
        builder.Property(x => x.NationalId).HasMaxLength(30);
        builder.Property(x => x.Address).HasMaxLength(300);
        builder.Property(x => x.EmergencyContactName).HasMaxLength(120);
        builder.Property(x => x.EmergencyContactPhone).HasMaxLength(30);
        // Encrypted at rest with AES-256-GCM (nvarchar(max) accommodates ciphertext + nonce + tag; business lengths validated via FluentValidation)
        builder.Property(x => x.Allergies).HasColumnType("nvarchar(max)");
        builder.Property(x => x.ChronicConditions).HasColumnType("nvarchar(max)");
        builder.Property(x => x.MedicalNotes).HasColumnType("nvarchar(max)");
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasIndex(x => x.PatientCode).IsUnique();
        builder.HasIndex(x => x.UserId).IsUnique().HasFilter("[UserId] IS NOT NULL");
        builder.HasIndex(x => x.NationalId).IsUnique().HasFilter("[NationalId] IS NOT NULL");
        builder.HasIndex(x => new { x.LastName, x.FirstName, x.Phone })
            .IncludeProperties(x => new { x.PatientCode, x.IsActive });

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class PatientAttachmentConfiguration : IEntityTypeConfiguration<PatientAttachment>
{
    public void Configure(EntityTypeBuilder<PatientAttachment> builder)
    {
        builder.ToTable("PatientAttachments", t =>
            t.HasCheckConstraint("CK_PatientAttachments_Size", "[FileSizeBytes] > 0 AND [FileSizeBytes] <= 10485760"));
        builder.Property(x => x.OriginalFileName).HasMaxLength(255).IsRequired();
        builder.Property(x => x.StoredFileName).HasMaxLength(100).IsRequired();
        builder.Property(x => x.ContentType).HasMaxLength(100).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(500);

        builder.HasIndex(x => x.StoredFileName).IsUnique();
        builder.HasIndex(x => new { x.PatientId, x.IsDeleted });

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.Attachments)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.MedicalRecord)
            .WithMany(m => m.Attachments)
            .HasForeignKey(x => x.MedicalRecordId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.UploadedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    public void Configure(EntityTypeBuilder<Appointment> builder)
    {
        builder.ToTable("Appointments", t =>
        {
            t.HasCheckConstraint("CK_Appointments_TimeRange", "[EndAtUtc] > [StartAtUtc]");
            t.HasCheckConstraint("CK_Appointments_Duration", "[DurationMinutes] BETWEEN 10 AND 480");
        });

        builder.Property(x => x.VisitType).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.CancellationReason).HasMaxLength(300);
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.Appointments)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.Appointments)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Operatory)
            .WithMany(o => o.Appointments)
            .HasForeignKey(x => x.OperatoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.TreatmentItem)
            .WithMany()
            .HasForeignKey(x => x.TreatmentItemId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => new { x.DoctorId, x.StartAtUtc, x.EndAtUtc })
            .IncludeProperties(x => new { x.Status, x.OperatoryId });

        builder.HasIndex(x => new { x.OperatoryId, x.StartAtUtc, x.EndAtUtc })
            .HasFilter("[OperatoryId] IS NOT NULL");

        builder.HasIndex(x => new { x.PatientId, x.StartAtUtc });
    }
}
