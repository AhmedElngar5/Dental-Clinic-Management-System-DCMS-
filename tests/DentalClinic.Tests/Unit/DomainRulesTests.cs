using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Tests.Unit;

public class DomainRulesTests
{
    [Fact]
    public void Appointment_ValidLifecycleTransitions_Succeed()
    {
        var now = DateTime.UtcNow;
        var appt = new Appointment { Id = 1, Status = AppointmentStatus.Scheduled };

        appt.TransitionTo(AppointmentStatus.Confirmed, null, now);
        appt.TransitionTo(AppointmentStatus.CheckedIn, null, now.AddMinutes(5));
        appt.TransitionTo(AppointmentStatus.Completed, null, now.AddMinutes(30));

        Assert.Equal(AppointmentStatus.Completed, appt.Status);
        Assert.NotNull(appt.CheckedInAtUtc);
        Assert.NotNull(appt.CompletedAtUtc);
    }

    [Fact]
    public void Appointment_CancelledWithoutReason_ThrowsValidationException()
    {
        var appt = new Appointment { Id = 1, Status = AppointmentStatus.Scheduled };
        Assert.Throws<ValidationAppException>(() => appt.TransitionTo(AppointmentStatus.Cancelled, "   ", DateTime.UtcNow));
    }

    [Fact]
    public void Appointment_CompletedCannotTransition_ThrowsConflict()
    {
        var appt = new Appointment { Id = 1, Status = AppointmentStatus.Completed };
        Assert.Throws<ConflictException>(() => appt.TransitionTo(AppointmentStatus.Cancelled, "Mistake", DateTime.UtcNow));
    }

    [Fact]
    public void MedicalRecord_FinalizedCannotBeMutated()
    {
        var record = new MedicalRecord { Id = 10, Status = MedicalRecordStatus.Draft };
        record.FinalizeRecord(DateTime.UtcNow);

        Assert.Throws<ConflictException>(() => record.EnsureMutable());
    }

    [Fact]
    public void Invoice_RejectsOverpayment_AndUpdatesStatusOnPartialAndFullPayment()
    {
        var now = DateTime.UtcNow;
        var invoice = new Invoice
        {
            InvoiceNumber = "INV-2026-0001",
            Items =
            [
                new InvoiceItem { Description = "Root Canal", Quantity = 1, UnitPrice = 2000m, LineTotal = 2000m }
            ]
        };

        invoice.RecalculateTotals(0m);
        invoice.Issue(now);

        Assert.Equal(2000m, invoice.TotalAmount);
        Assert.Throws<DomainException>(() => invoice.ApplyPayment(2500m, now));

        invoice.ApplyPayment(800m, now);
        Assert.Equal(InvoiceStatus.PartiallyPaid, invoice.Status);
        Assert.Equal(1200m, invoice.BalanceDue);

        invoice.ApplyPayment(1200m, now);
        Assert.Equal(InvoiceStatus.Paid, invoice.Status);
        Assert.Equal(0m, invoice.BalanceDue);
    }

    [Fact]
    public void Invoice_WithPaymentsCannotBeVoided()
    {
        var now = DateTime.UtcNow;
        var invoice = new Invoice
        {
            InvoiceNumber = "INV-2026-0002",
            Items = [new InvoiceItem { Description = "Filling", Quantity = 1, UnitPrice = 1000m, LineTotal = 1000m }]
        };
        invoice.RecalculateTotals(0m);
        invoice.Issue(now);
        invoice.ApplyPayment(500m, now);

        Assert.Throws<ConflictException>(() => invoice.VoidInvoice("Entered by mistake", now));
    }

    [Fact]
    public void TreatmentPlan_RecalculateStatus_MarksCompletedWhenAllActiveItemsDone()
    {
        var now = DateTime.UtcNow;
        var plan = new TreatmentPlan
        {
            Status = TreatmentPlanStatus.Approved,
            Items =
            [
                new TreatmentItem { UnitPrice = 500m, Status = TreatmentItemStatus.Completed },
                new TreatmentItem { UnitPrice = 900m, Status = TreatmentItemStatus.Cancelled },
                new TreatmentItem { UnitPrice = 1200m, Status = TreatmentItemStatus.Completed }
            ]
        };

        plan.RecalculateStatus(now);

        Assert.Equal(TreatmentPlanStatus.Completed, plan.Status);
        Assert.Equal(100m, plan.CompletionPercentage);
        Assert.Equal(1700m, plan.TotalEstimatedAmount);
    }
}
