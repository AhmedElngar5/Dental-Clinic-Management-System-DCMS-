using DentalClinic.Domain.Common;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Domain.Entities;

public class Procedure : AuditableEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public ProcedureCategory Category { get; set; }
    public int DefaultDurationMinutes { get; set; } = 30;
    public decimal DefaultPrice { get; set; }
    public bool RequiresTooth { get; set; } = true;
    public bool RequiresSurface { get; set; }
    public bool IsActive { get; set; } = true;
}

public class TreatmentPlan : ConcurrencyAuditableEntity
{
    public string PlanNumber { get; set; } = string.Empty;
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string? ClinicalNotes { get; set; }
    public TreatmentPlanStatus Status { get; set; } = TreatmentPlanStatus.Proposed;
    public DateTime? CompletedAtUtc { get; set; }

    public ICollection<TreatmentItem> Items { get; set; } = [];
    public ICollection<Invoice> Invoices { get; set; } = [];

    public decimal TotalEstimatedAmount =>
        Items.Where(i => i.Status != TreatmentItemStatus.Cancelled)
             .Sum(i => Math.Max(0m, i.UnitPrice - i.DiscountAmount));

    public decimal CompletionPercentage
    {
        get
        {
            var active = Items.Where(i => i.Status != TreatmentItemStatus.Cancelled).ToList();
            if (active.Count == 0) return 0m;
            var completed = active.Count(i => i.Status == TreatmentItemStatus.Completed);
            return Math.Round((decimal)completed / active.Count * 100m, 2);
        }
    }

    public void RecalculateStatus(DateTime utcNow)
    {
        if (Status == TreatmentPlanStatus.Cancelled)
            return;

        var active = Items.Where(i => i.Status != TreatmentItemStatus.Cancelled).ToList();
        if (active.Count == 0)
        {
            Status = TreatmentPlanStatus.Cancelled;
            CompletedAtUtc = null;
            UpdatedAtUtc = utcNow;
            return;
        }

        if (active.All(i => i.Status == TreatmentItemStatus.Completed))
        {
            Status = TreatmentPlanStatus.Completed;
            CompletedAtUtc ??= utcNow;
        }
        else if (active.Any(i => i.Status is TreatmentItemStatus.InProgress or TreatmentItemStatus.Completed))
        {
            Status = TreatmentPlanStatus.InProgress;
            CompletedAtUtc = null;
        }
        else if (Status is TreatmentPlanStatus.Completed or TreatmentPlanStatus.InProgress)
        {
            Status = TreatmentPlanStatus.Approved;
            CompletedAtUtc = null;
        }
        UpdatedAtUtc = utcNow;
    }
}

public class TreatmentItem : ConcurrencyAuditableEntity
{
    public int TreatmentPlanId { get; set; }
    public TreatmentPlan TreatmentPlan { get; set; } = null!;
    public int ProcedureId { get; set; }
    public Procedure Procedure { get; set; } = null!;
    public int? AssignedDoctorId { get; set; }
    public Doctor? AssignedDoctor { get; set; }
    public byte? ToothNumber { get; set; }
    public ToothCatalog? Tooth { get; set; }
    public string? Surfaces { get; set; }

    /// <summary>Snapshot of Procedure.Name when added so future catalog edits never alter historical plans.</summary>
    public string ProcedureNameSnapshot { get; set; } = string.Empty;
    /// <summary>Snapshot of Procedure price when added (BR-18).</summary>
    public decimal UnitPrice { get; set; }
    public decimal DiscountAmount { get; set; }
    public int PriorityOrder { get; set; } = 1;
    public TreatmentItemStatus Status { get; set; } = TreatmentItemStatus.Planned;
    public DateTime? CompletedAtUtc { get; set; }
    public string? Notes { get; set; }

    public decimal NetPrice => Math.Max(0m, UnitPrice - DiscountAmount);
}

public class Invoice : ConcurrencyAuditableEntity
{
    public string InvoiceNumber { get; set; } = string.Empty;
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int? TreatmentPlanId { get; set; }
    public TreatmentPlan? TreatmentPlan { get; set; }
    public int IssuedByUserId { get; set; }

    public InvoiceStatus Status { get; set; } = InvoiceStatus.Draft;
    public decimal SubTotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public DateTime? IssuedAtUtc { get; set; }
    public DateOnly? DueDate { get; set; }
    public string? VoidReason { get; set; }
    public string? Notes { get; set; }

    public decimal BalanceDue => Status == InvoiceStatus.Voided ? 0m : Math.Max(0m, TotalAmount - PaidAmount);

    public ICollection<InvoiceItem> Items { get; set; } = [];
    public ICollection<Payment> Payments { get; set; } = [];

    public void RecalculateTotals(decimal taxRatePercent)
    {
        SubTotal = Math.Round(Items.Where(i => !i.IsVoided).Sum(i => i.LineTotal), 2, MidpointRounding.AwayFromZero);
        DiscountAmount = Math.Round(DiscountAmount, 2, MidpointRounding.AwayFromZero);
        if (DiscountAmount < 0m)
            throw new DomainException("Invoice discount cannot be negative.");
        if (DiscountAmount > SubTotal)
            throw new DomainException("Invoice discount cannot exceed subtotal.");

        var taxable = SubTotal - DiscountAmount;
        TaxAmount = Math.Round(taxable * (taxRatePercent / 100m), 2, MidpointRounding.AwayFromZero);
        TotalAmount = taxable + TaxAmount;
    }

    public void Issue(DateTime utcNow)
    {
        if (Status == InvoiceStatus.Voided)
            throw new ConflictException("Voided invoices cannot be issued.");
        if (Status != InvoiceStatus.Draft)
            return;
        if (Items.Count == 0 || TotalAmount <= 0)
            throw new DomainException("Cannot issue an empty or zero-total invoice.");

        Status = InvoiceStatus.Issued;
        IssuedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void ApplyPayment(decimal amount, DateTime utcNow)
    {
        if (Status is InvoiceStatus.Draft or InvoiceStatus.Voided or InvoiceStatus.Paid)
            throw new ConflictException($"Cannot record payment on invoice #{InvoiceNumber} with status '{Status}'.");

        if (amount <= 0)
            throw new DomainException("Payment amount must be greater than zero.");

        if (amount > BalanceDue)
            throw new DomainException($"Payment amount ({amount:F2}) exceeds outstanding balance ({BalanceDue:F2}).");

        PaidAmount = Math.Round(PaidAmount + amount, 2, MidpointRounding.AwayFromZero);
        Status = PaidAmount >= TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.PartiallyPaid;
        UpdatedAtUtc = utcNow;
    }

    public void ApplyReversal(decimal reversalAmount, DateTime utcNow)
    {
        if (Status == InvoiceStatus.Voided)
            throw new ConflictException("Cannot reverse a payment on a voided invoice.");

        if (reversalAmount <= 0 || reversalAmount > PaidAmount)
            throw new DomainException("Invalid payment reversal amount.");

        PaidAmount = Math.Round(PaidAmount - reversalAmount, 2, MidpointRounding.AwayFromZero);
        Status = PaidAmount == 0m ? InvoiceStatus.Issued : InvoiceStatus.PartiallyPaid;
        UpdatedAtUtc = utcNow;
    }

    public void VoidInvoice(string reason, DateTime utcNow)
    {
        if (Status == InvoiceStatus.Voided)
            throw new ConflictException($"Invoice #{InvoiceNumber} is already voided.");
        if (PaidAmount > 0m)
            throw new ConflictException("Cannot void an invoice with collected payments. Reverse payments first.");
        if (string.IsNullOrWhiteSpace(reason))
            throw new ValidationAppException("reason", "Void reason is required.");

        Status = InvoiceStatus.Voided;
        VoidReason = reason.Trim();
        foreach (var item in Items)
            item.IsVoided = true;
        UpdatedAtUtc = utcNow;
    }
}

public class InvoiceItem : BaseEntity
{
    public int InvoiceId { get; set; }
    public Invoice Invoice { get; set; } = null!;
    public int? TreatmentItemId { get; set; }
    public TreatmentItem? TreatmentItem { get; set; }
    public int? ProcedureId { get; set; }
    public Procedure? Procedure { get; set; }
    public string Description { get; set; } = string.Empty;
    public int Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; }
    public decimal LineTotal { get; set; }
    public bool IsVoided { get; set; }
}

public class Payment : BaseEntity
{
    public string PaymentNumber { get; set; } = string.Empty;
    public int InvoiceId { get; set; }
    public Invoice Invoice { get; set; } = null!;
    public int RecordedByUserId { get; set; }
    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public string? ReferenceNumber { get; set; }
    public bool IsReversal { get; set; }
    public int? ReversedPaymentId { get; set; }
    public Payment? ReversedPayment { get; set; }
    public DateTime PaidAtUtc { get; set; }
    public string? Notes { get; set; }
}
