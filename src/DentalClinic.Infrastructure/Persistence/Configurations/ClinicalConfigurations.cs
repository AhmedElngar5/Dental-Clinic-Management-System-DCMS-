using DentalClinic.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DentalClinic.Infrastructure.Persistence.Configurations;

public class ToothCatalogConfiguration : IEntityTypeConfiguration<ToothCatalog>
{
    public void Configure(EntityTypeBuilder<ToothCatalog> builder)
    {
        builder.ToTable("ToothCatalog", t =>
        {
            t.HasCheckConstraint("CK_ToothCatalog_Quadrant", "[Quadrant] BETWEEN 1 AND 8");
            t.HasCheckConstraint("CK_ToothCatalog_Position", "[PositionInQuadrant] BETWEEN 1 AND 8");
        });
        builder.HasKey(x => x.ToothNumber);
        builder.Property(x => x.ToothNumber).ValueGeneratedNever();
        builder.Property(x => x.Name).HasMaxLength(100).IsRequired();
    }
}

public class MedicalRecordConfiguration : IEntityTypeConfiguration<MedicalRecord>
{
    public void Configure(EntityTypeBuilder<MedicalRecord> builder)
    {
        builder.ToTable("MedicalRecords");
        // Encrypted at rest with AES-256-GCM (business max lengths validated in FluentValidation)
        builder.Property(x => x.ChiefComplaint).HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(x => x.MedicalHistoryUpdate).HasColumnType("nvarchar(max)");
        builder.Property(x => x.ExaminationFindings).HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(x => x.ClinicalNotes).HasColumnType("nvarchar(max)");
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.MedicalRecords)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.MedicalRecords)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Appointment)
            .WithOne(a => a.MedicalRecord)
            .HasForeignKey<MedicalRecord>(x => x.AppointmentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => x.AppointmentId).IsUnique().HasFilter("[AppointmentId] IS NOT NULL");
        builder.HasIndex(x => new { x.PatientId, x.VisitDateUtc });
    }
}

public class MedicalRecordAddendumConfiguration : IEntityTypeConfiguration<MedicalRecordAddendum>
{
    public void Configure(EntityTypeBuilder<MedicalRecordAddendum> builder)
    {
        builder.ToTable("MedicalRecordAddenda");
        builder.Property(x => x.AddendumNote).HasColumnType("nvarchar(max)").IsRequired();

        builder.HasOne(x => x.MedicalRecord)
            .WithMany(m => m.Addenda)
            .HasForeignKey(x => x.MedicalRecordId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.AuthorDoctor)
            .WithMany()
            .HasForeignKey(x => x.AuthorDoctorId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class DiagnosisConfiguration : IEntityTypeConfiguration<Diagnosis>
{
    public void Configure(EntityTypeBuilder<Diagnosis> builder)
    {
        builder.ToTable("Diagnoses");
        builder.Property(x => x.Surfaces).HasMaxLength(10);
        builder.Property(x => x.Code).HasMaxLength(30);
        builder.Property(x => x.Description).HasColumnType("nvarchar(max)").IsRequired();

        builder.HasOne(x => x.MedicalRecord)
            .WithMany(m => m.Diagnoses)
            .HasForeignKey(x => x.MedicalRecordId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Tooth)
            .WithMany()
            .HasForeignKey(x => x.ToothNumber)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ToothConditionConfiguration : IEntityTypeConfiguration<ToothCondition>
{
    public void Configure(EntityTypeBuilder<ToothCondition> builder)
    {
        builder.ToTable("ToothConditions");
        builder.Property(x => x.Notes).HasColumnType("nvarchar(max)");

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.ToothConditions)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Tooth)
            .WithMany()
            .HasForeignKey(x => x.ToothNumber)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.MedicalRecord)
            .WithMany(m => m.ToothConditions)
            .HasForeignKey(x => x.MedicalRecordId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.RecordedByDoctor)
            .WithMany()
            .HasForeignKey(x => x.RecordedByDoctorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.SupersededBy)
            .WithMany()
            .HasForeignKey(x => x.SupersededById)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => new { x.PatientId, x.ToothNumber })
            .HasFilter("[IsCurrent] = 1");

        builder.HasIndex(x => new { x.PatientId, x.ToothNumber, x.RecordedAtUtc });
    }
}

public class PrescriptionConfiguration : IEntityTypeConfiguration<Prescription>
{
    public void Configure(EntityTypeBuilder<Prescription> builder)
    {
        builder.ToTable("Prescriptions");
        builder.Property(x => x.PrescriptionNumber).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Notes).HasColumnType("nvarchar(max)");

        builder.HasIndex(x => x.PrescriptionNumber).IsUnique();
        builder.HasIndex(x => new { x.PatientId, x.IssuedAtUtc });

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.Prescriptions)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.Prescriptions)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.MedicalRecord)
            .WithMany(m => m.Prescriptions)
            .HasForeignKey(x => x.MedicalRecordId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Appointment)
            .WithMany()
            .HasForeignKey(x => x.AppointmentId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class PrescriptionItemConfiguration : IEntityTypeConfiguration<PrescriptionItem>
{
    public void Configure(EntityTypeBuilder<PrescriptionItem> builder)
    {
        builder.ToTable("PrescriptionItems", t =>
            t.HasCheckConstraint("CK_PrescriptionItems_Duration", "[DurationDays] > 0"));
        builder.Property(x => x.MedicationName).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Dosage).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Frequency).HasMaxLength(100).IsRequired();
        builder.Property(x => x.Quantity).HasMaxLength(40);
        builder.Property(x => x.Instructions).HasMaxLength(300);

        builder.HasOne(x => x.Prescription)
            .WithMany(p => p.Items)
            .HasForeignKey(x => x.PrescriptionId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
