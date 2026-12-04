using DentalClinic.Domain.Entities;
using DentalClinic.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DentalClinic.Infrastructure.Persistence.Configurations;

public class ProcedureConfiguration : IEntityTypeConfiguration<Procedure>
{
    public void Configure(EntityTypeBuilder<Procedure> builder)
    {
        builder.ToTable("Procedures", t =>
        {
            t.HasCheckConstraint("CK_Procedures_Duration", "[DefaultDurationMinutes] > 0");
            t.HasCheckConstraint("CK_Procedures_Price", "[DefaultPrice] >= 0");
        });
        builder.Property(x => x.Code).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Name).HasMaxLength(150).IsRequired();
        builder.Property(x => x.DefaultPrice).HasPrecision(18, 2);

        builder.HasIndex(x => x.Code).IsUnique();
    }
}

public class TreatmentPlanConfiguration : IEntityTypeConfiguration<TreatmentPlan>
{
    public void Configure(EntityTypeBuilder<TreatmentPlan> builder)
    {
        builder.ToTable("TreatmentPlans");
        builder.Property(x => x.PlanNumber).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Title).HasMaxLength(150).IsRequired();
        builder.Property(x => x.ClinicalNotes).HasMaxLength(1000);
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasIndex(x => x.PlanNumber).IsUnique();
        builder.HasIndex(x => new { x.PatientId, x.Status });

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.TreatmentPlans)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Doctor)
            .WithMany(d => d.TreatmentPlans)
            .HasForeignKey(x => x.DoctorId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class TreatmentItemConfiguration : IEntityTypeConfiguration<TreatmentItem>
{
    public void Configure(EntityTypeBuilder<TreatmentItem> builder)
    {
        builder.ToTable("TreatmentItems", t =>
        {
            t.HasCheckConstraint("CK_TreatmentItems_Price", "[UnitPrice] >= 0");
            t.HasCheckConstraint("CK_TreatmentItems_Discount", "[DiscountAmount] >= 0");
        });
        builder.Property(x => x.Surfaces).HasMaxLength(10);
        builder.Property(x => x.ProcedureNameSnapshot).HasMaxLength(150).IsRequired();
        builder.Property(x => x.UnitPrice).HasPrecision(18, 2);
        builder.Property(x => x.DiscountAmount).HasPrecision(18, 2);
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasOne(x => x.TreatmentPlan)
            .WithMany(p => p.Items)
            .HasForeignKey(x => x.TreatmentPlanId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Procedure)
            .WithMany()
            .HasForeignKey(x => x.ProcedureId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.AssignedDoctor)
            .WithMany()
            .HasForeignKey(x => x.AssignedDoctorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Tooth)
            .WithMany()
            .HasForeignKey(x => x.ToothNumber)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class InvoiceConfiguration : IEntityTypeConfiguration<Invoice>
{
    public void Configure(EntityTypeBuilder<Invoice> builder)
    {
        builder.ToTable("Invoices", t =>
        {
            t.HasCheckConstraint("CK_Invoices_SubTotal", "[SubTotal] >= 0");
            t.HasCheckConstraint("CK_Invoices_Discount", "[DiscountAmount] >= 0");
            t.HasCheckConstraint("CK_Invoices_Tax", "[TaxAmount] >= 0");
            t.HasCheckConstraint("CK_Invoices_Total", "[TotalAmount] >= 0");
            t.HasCheckConstraint("CK_Invoices_Paid", "[PaidAmount] >= 0 AND [PaidAmount] <= [TotalAmount]");
        });

        builder.Property(x => x.InvoiceNumber).HasMaxLength(30).IsRequired();
        builder.Property(x => x.SubTotal).HasPrecision(18, 2);
        builder.Property(x => x.DiscountAmount).HasPrecision(18, 2);
        builder.Property(x => x.TaxAmount).HasPrecision(18, 2);
        builder.Property(x => x.TotalAmount).HasPrecision(18, 2);
        builder.Property(x => x.PaidAmount).HasPrecision(18, 2);
        builder.Property(x => x.VoidReason).HasMaxLength(300);
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasIndex(x => x.InvoiceNumber).IsUnique();
        builder.HasIndex(x => new { x.Status, x.CreatedAtUtc })
            .IncludeProperties(x => new { x.TotalAmount, x.PaidAmount });

        builder.HasOne(x => x.Patient)
            .WithMany(p => p.Invoices)
            .HasForeignKey(x => x.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.TreatmentPlan)
            .WithMany(tp => tp.Invoices)
            .HasForeignKey(x => x.TreatmentPlanId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.IssuedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class InvoiceItemConfiguration : IEntityTypeConfiguration<InvoiceItem>
{
    public void Configure(EntityTypeBuilder<InvoiceItem> builder)
    {
        builder.ToTable("InvoiceItems", t =>
        {
            t.HasCheckConstraint("CK_InvoiceItems_Qty", "[Quantity] > 0");
            t.HasCheckConstraint("CK_InvoiceItems_UnitPrice", "[UnitPrice] >= 0");
            t.HasCheckConstraint("CK_InvoiceItems_LineTotal", "[LineTotal] >= 0");
        });

        builder.Property(x => x.Description).HasMaxLength(200).IsRequired();
        builder.Property(x => x.UnitPrice).HasPrecision(18, 2);
        builder.Property(x => x.LineTotal).HasPrecision(18, 2);

        builder.HasIndex(x => x.TreatmentItemId)
            .IsUnique()
            .HasFilter("[TreatmentItemId] IS NOT NULL AND [IsVoided] = 0");

        builder.HasOne(x => x.Invoice)
            .WithMany(i => i.Items)
            .HasForeignKey(x => x.InvoiceId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.TreatmentItem)
            .WithMany()
            .HasForeignKey(x => x.TreatmentItemId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Procedure)
            .WithMany()
            .HasForeignKey(x => x.ProcedureId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("Payments", t =>
            t.HasCheckConstraint("CK_Payments_AmountNonZero", "[Amount] <> 0"));

        builder.Property(x => x.PaymentNumber).HasMaxLength(30).IsRequired();
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.ReferenceNumber).HasMaxLength(100);
        builder.Property(x => x.Notes).HasMaxLength(300);

        builder.HasIndex(x => x.PaymentNumber).IsUnique();
        builder.HasIndex(x => x.PaidAtUtc)
            .IsDescending()
            .IncludeProperties(x => new { x.Amount, x.PaymentMethod });

        builder.HasOne(x => x.Invoice)
            .WithMany(i => i.Payments)
            .HasForeignKey(x => x.InvoiceId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.ReversedPayment)
            .WithMany()
            .HasForeignKey(x => x.ReversedPaymentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.RecordedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
