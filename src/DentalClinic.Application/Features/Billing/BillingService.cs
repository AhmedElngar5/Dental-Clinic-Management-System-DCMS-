using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Billing;

public sealed record InvoiceItemDto(
    int Id,
    int? TreatmentItemId,
    int? ProcedureId,
    string Description,
    int Quantity,
    decimal UnitPrice,
    decimal LineTotal,
    bool IsVoided);

public sealed record PaymentDto(
    int Id,
    string PaymentNumber,
    int InvoiceId,
    string InvoiceNumber,
    decimal Amount,
    PaymentMethod PaymentMethod,
    string? ReferenceNumber,
    bool IsReversal,
    int? ReversedPaymentId,
    DateTime PaidAtUtc,
    string? Notes,
    bool IsAlreadyReversed = false);

public sealed record InvoiceDto(
    int Id,
    string InvoiceNumber,
    int PatientId,
    string PatientCode,
    string PatientName,
    int? TreatmentPlanId,
    InvoiceStatus Status,
    decimal SubTotal,
    decimal DiscountAmount,
    decimal TaxAmount,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceDue,
    DateTime? IssuedAtUtc,
    DateOnly? DueDate,
    string? VoidReason,
    string? Notes,
    byte[] RowVersion,
    DateTime CreatedAtUtc,
    IReadOnlyList<InvoiceItemDto> Items,
    IReadOnlyList<PaymentDto> Payments);

public sealed record PrintableInvoiceDto(
    string ClinicName,
    string ClinicPhone,
    string ClinicAddress,
    string? TaxRegistrationNumber,
    string CurrencyCode,
    InvoiceDto Invoice,
    string PatientPhone,
    string? PatientAddress);

public sealed record CustomInvoiceLineInput(int? ProcedureId, string Description, int Quantity, decimal UnitPrice);

public sealed record CreateInvoiceRequest(
    int PatientId,
    int? TreatmentPlanId,
    IReadOnlyList<int>? TreatmentItemIds,
    IReadOnlyList<CustomInvoiceLineInput>? CustomLines,
    decimal DiscountAmount = 0m,
    bool ApplyClinicTax = true,
    bool IssueImmediately = true,
    DateOnly? DueDate = null,
    string? Notes = null);

public sealed record VoidInvoiceRequest(string Reason);

public sealed record CreatePaymentRequest(
    int InvoiceId,
    decimal Amount,
    PaymentMethod PaymentMethod,
    string? ReferenceNumber,
    string? Notes,
    byte[]? InvoiceRowVersion = null);

public sealed record ReversePaymentRequest(string Reason);

public sealed class CreatePaymentValidator : AbstractValidator<CreatePaymentRequest>
{
    public CreatePaymentValidator()
    {
        RuleFor(x => x.InvoiceId).GreaterThan(0);
        RuleFor(x => x.Amount).GreaterThan(0m).LessThanOrEqualTo(10_000_000m)
            .PrecisionScale(18, 2, true)
            .WithMessage("Payment amount must be greater than 0 and have at most 2 decimal places.");
        RuleFor(x => x.PaymentMethod).IsInEnum();
        RuleFor(x => x.ReferenceNumber).MaximumLength(100);
        RuleFor(x => x.Notes).MaximumLength(300);
    }
}

public sealed class CreateInvoiceRequestValidator : AbstractValidator<CreateInvoiceRequest>
{
    public CreateInvoiceRequestValidator()
    {
        RuleFor(x => x.PatientId).GreaterThan(0);
        RuleFor(x => x.DiscountAmount).GreaterThanOrEqualTo(0m).LessThanOrEqualTo(10_000_000m)
            .PrecisionScale(18, 2, true)
            .WithMessage("Discount amount must be non-negative and have at most 2 decimal places.");
        RuleFor(x => x.Notes).MaximumLength(500);
        RuleForEach(x => x.CustomLines).ChildRules(l =>
        {
            l.RuleFor(i => i.Description).NotEmpty().MaximumLength(200);
            l.RuleFor(i => i.Quantity).InclusiveBetween(1, 1000);
            l.RuleFor(i => i.UnitPrice).GreaterThanOrEqualTo(0m).LessThanOrEqualTo(10_000_000m)
                .PrecisionScale(18, 2, true);
        });
    }
}

public interface IBillingService
{
    Task<PagedResult<InvoiceDto>> ListInvoicesAsync(PagedQuery query, int? patientId, InvoiceStatus? status, CancellationToken ct = default);
    Task<InvoiceDto> GetInvoiceByIdAsync(int id, CancellationToken ct = default);
    Task<PrintableInvoiceDto> GetPrintableInvoiceAsync(int id, CancellationToken ct = default);
    Task<InvoiceDto> CreateInvoiceAsync(CreateInvoiceRequest request, CancellationToken ct = default);
    Task<InvoiceDto> IssueInvoiceAsync(int id, CancellationToken ct = default);
    Task<InvoiceDto> VoidInvoiceAsync(int id, VoidInvoiceRequest request, CancellationToken ct = default);

    Task<PagedResult<PaymentDto>> ListPaymentsAsync(PagedQuery query, int? invoiceId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default);
    Task<PaymentDto> RecordPaymentAsync(CreatePaymentRequest request, CancellationToken ct = default);
    Task<PaymentDto> ReversePaymentAsync(int paymentId, ReversePaymentRequest request, CancellationToken ct = default);
}

public class BillingService : IBillingService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<CreatePaymentRequest> _paymentValidator;
    private readonly IValidator<CreateInvoiceRequest> _invoiceValidator;

    public BillingService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<CreatePaymentRequest> paymentValidator,
        IValidator<CreateInvoiceRequest> invoiceValidator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _paymentValidator = paymentValidator;
        _invoiceValidator = invoiceValidator;
    }

    public async Task<PagedResult<InvoiceDto>> ListInvoicesAsync(PagedQuery query, int? patientId, InvoiceStatus? status, CancellationToken ct = default)
    {
        var q = _db.Invoices.AsNoTracking()
            .Include(i => i.Patient)
            .Include(i => i.Items)
            .Include(i => i.Payments)
            .AsQueryable();

        if (IsDoctorOnly())
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            q = q.Where(i =>
                (i.TreatmentPlan != null && i.TreatmentPlan.DoctorId == ownDoctorId) ||
                i.Items.Any(ii => ii.TreatmentItem != null && ii.TreatmentItem.AssignedDoctorId == ownDoctorId));
        }

        if (patientId.HasValue) q = q.Where(i => i.PatientId == patientId.Value);
        if (status.HasValue) q = q.Where(i => i.Status == status.Value);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(i =>
                i.InvoiceNumber.ToLower().Contains(s) ||
                (i.Patient.FirstName + " " + i.Patient.LastName).ToLower().Contains(s) ||
                i.Patient.PatientCode.ToLower().Contains(s));
        }

        var ordered = query.SortBy?.ToLowerInvariant() switch
        {
            "number" => query.SortDescending ? q.OrderByDescending(i => i.InvoiceNumber) : q.OrderBy(i => i.InvoiceNumber),
            "total" => query.SortDescending ? q.OrderByDescending(i => i.TotalAmount) : q.OrderBy(i => i.TotalAmount),
            _ => query.SortDescending || string.IsNullOrWhiteSpace(query.SortBy)
                ? q.OrderByDescending(i => i.CreatedAtUtc)
                : q.OrderBy(i => i.CreatedAtUtc)
        };

        var paged = await ordered.ToPagedResultAsync(query.PageNumber, query.PageSize, ct);

        return new PagedResult<InvoiceDto>(
            paged.Items.Select(i => MapInvoice(i, isDoctorOnly: IsDoctorOnly())).ToList(),
            paged.PageNumber,
            paged.PageSize,
            paged.TotalCount,
            paged.TotalPages);
    }

    public async Task<InvoiceDto> GetInvoiceByIdAsync(int id, CancellationToken ct = default)
    {
        var inv = await _db.Invoices.AsNoTracking()
            .Include(i => i.Patient)
            .Include(i => i.Items)
            .Include(i => i.Payments)
            .Include(i => i.TreatmentPlan)
            .FirstOrDefaultAsync(i => i.Id == id, ct)
            ?? throw new NotFoundException(nameof(Invoice), id);

        if (IsDoctorOnly())
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            var itemIds = inv.Items.Where(x => x.TreatmentItemId != null).Select(x => x.TreatmentItemId!.Value).ToList();
            bool ownsPlan = inv.TreatmentPlan?.DoctorId == ownDoctorId;
            bool ownsItem = itemIds.Count > 0 && await _db.TreatmentItems.AsNoTracking()
                .AnyAsync(ti => itemIds.Contains(ti.Id) && ti.AssignedDoctorId == ownDoctorId, ct);
            if (!ownsPlan && !ownsItem)
                throw new ForbiddenException("Doctors may only view invoices linked to their own treatment plans.");
        }

        return MapInvoice(inv, isDoctorOnly: IsDoctorOnly());
    }

    public async Task<PrintableInvoiceDto> GetPrintableInvoiceAsync(int id, CancellationToken ct = default)
    {
        var inv = await _db.Invoices.AsNoTracking()
            .Include(i => i.Patient)
            .Include(i => i.Items)
            .Include(i => i.Payments)
            .FirstOrDefaultAsync(i => i.Id == id, ct)
            ?? throw new NotFoundException(nameof(Invoice), id);

        var clinic = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);

        bool isReceptionistOnly = _currentUser.IsInRole(ClinicRoles.Receptionist) &&
                                  !_currentUser.IsInRole(ClinicRoles.Admin) &&
                                  !_currentUser.IsInRole(ClinicRoles.Accountant);

        return new PrintableInvoiceDto(
            clinic.ClinicName,
            clinic.Phone,
            clinic.Address,
            clinic.TaxRegistrationNumber,
            clinic.CurrencyCode,
            MapInvoice(inv),
            inv.Patient.Phone,
            isReceptionistOnly ? null : inv.Patient.Address);
    }

    public async Task<InvoiceDto> CreateInvoiceAsync(CreateInvoiceRequest request, CancellationToken ct = default)
    {
        await _invoiceValidator.EnsureValidAsync(request, ct);

        if (!await _db.Patients.AnyAsync(p => p.Id == request.PatientId && p.IsActive, ct))
            throw new NotFoundException("Active Patient", request.PatientId);

        if (request.DiscountAmount < 0m)
            throw new ValidationAppException("discountAmount", "Discount cannot be negative.");

        if (request.Notes is { Length: > 500 })
            throw new ValidationAppException("notes", "Invoice notes cannot exceed 500 characters.");

        if (request.TreatmentPlanId.HasValue)
        {
            var planMatchesPatient = await _db.TreatmentPlans.AsNoTracking()
                .AnyAsync(tp => tp.Id == request.TreatmentPlanId.Value && tp.PatientId == request.PatientId, ct);
            if (!planMatchesPatient)
                throw new ValidationAppException("treatmentPlanId", $"Treatment plan #{request.TreatmentPlanId.Value} was not found for patient #{request.PatientId}.");
        }

        bool hasPlanItems = request.TreatmentItemIds is { Count: > 0 };
        bool hasCustom = request.CustomLines is { Count: > 0 };
        if (!hasPlanItems && !hasCustom)
            throw new ValidationAppException("items", "An invoice must contain at least one treatment item or custom line item.");

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        decimal taxRate = request.ApplyClinicTax ? settings.DefaultTaxRatePercent : 0m;
        var now = _dateTime.UtcNow;

        // Batch-validate custom-line procedure IDs outside the billing app lock
        HashSet<int> validCustomProcIds = [];
        if (hasCustom)
        {
            var customProcIds = request.CustomLines!
                .Where(l => l.ProcedureId.HasValue)
                .Select(l => l.ProcedureId!.Value)
                .Distinct()
                .ToList();
            if (customProcIds.Count > 0)
            {
                validCustomProcIds = await _db.Procedures.AsNoTracking()
                    .Where(p => customProcIds.Contains(p.Id))
                    .Select(p => p.Id)
                    .ToHashSetAsync(ct);
            }
        }

        var invoiceId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_Billing_InvoiceCreate", innerCt);
            var nextNum = (await _db.Invoices.MaxAsync(i => (int?)i.Id, innerCt) ?? 0) + 1;
            var invoice = new Invoice
            {
                InvoiceNumber = $"INV-{now:yyyy}-{nextNum:D4}",
                PatientId = request.PatientId,
                TreatmentPlanId = request.TreatmentPlanId,
                IssuedByUserId = _currentUser.UserIdRequired,
                DiscountAmount = Math.Round(request.DiscountAmount, 2, MidpointRounding.AwayFromZero),
                DueDate = request.DueDate,
                Notes = request.Notes?.Trim(),
                Status = InvoiceStatus.Draft
            };

            if (hasPlanItems)
            {
                var requestedIds = request.TreatmentItemIds!.Distinct().ToList();
                var treatmentItems = await _db.TreatmentItems
                    .Include(ti => ti.TreatmentPlan)
                    .Where(ti => requestedIds.Contains(ti.Id))
                    .ToListAsync(innerCt);

                if (treatmentItems.Count != requestedIds.Count)
                    throw new NotFoundException("One or more specified treatment items were not found.");

                var alreadyBilledIds = await _db.InvoiceItems.AsNoTracking()
                    .Where(ii => ii.TreatmentItemId != null && !ii.IsVoided && requestedIds.Contains(ii.TreatmentItemId.Value))
                    .Select(ii => ii.TreatmentItemId!.Value)
                    .ToListAsync(innerCt);

                if (alreadyBilledIds.Count > 0)
                    throw new ConflictException($"Treatment item(s) [{string.Join(", ", alreadyBilledIds)}] have already been billed on an active invoice.");

                foreach (var ti in treatmentItems)
                {
                    if (ti.TreatmentPlan.PatientId != request.PatientId)
                        throw new DomainException($"Treatment item #{ti.Id} does not belong to patient #{request.PatientId}.");

                    if (request.TreatmentPlanId.HasValue && ti.TreatmentPlanId != request.TreatmentPlanId.Value)
                        throw new ValidationAppException("treatmentItemIds", $"Treatment item #{ti.Id} does not belong to treatment plan #{request.TreatmentPlanId.Value}.");

                    if (ti.Status == TreatmentItemStatus.Cancelled || ti.TreatmentPlan.Status == TreatmentPlanStatus.Cancelled)
                        throw new DomainException($"Cancelled treatment item #{ti.Id} cannot be billed.");

                    invoice.Items.Add(new InvoiceItem
                    {
                        TreatmentItemId = ti.Id,
                        ProcedureId = ti.ProcedureId,
                        Description = ti.ToothNumber.HasValue
                            ? $"{ti.ProcedureNameSnapshot} (Tooth #{ti.ToothNumber}{(string.IsNullOrEmpty(ti.Surfaces) ? "" : $" {ti.Surfaces}")})"
                            : ti.ProcedureNameSnapshot,
                        Quantity = 1,
                        UnitPrice = ti.NetPrice,
                        LineTotal = ti.NetPrice
                    });
                }
            }

            if (hasCustom)
            {
                foreach (var line in request.CustomLines!)
                {
                    if (string.IsNullOrWhiteSpace(line.Description))
                        throw new ValidationAppException("customLines", "Line description is required.");
                    if (line.Description.Trim().Length > 200)
                        throw new ValidationAppException("customLines", "Line description cannot exceed 200 characters.");
                    if (line.Quantity <= 0)
                        throw new ValidationAppException("customLines", "Line quantity must be greater than zero.");
                    if (line.UnitPrice < 0m)
                        throw new ValidationAppException("customLines", "Line unit price cannot be negative.");
                    if (line.ProcedureId.HasValue && !validCustomProcIds.Contains(line.ProcedureId.Value))
                        throw new NotFoundException(nameof(Procedure), line.ProcedureId.Value);

                    var unit = Math.Round(line.UnitPrice, 2, MidpointRounding.AwayFromZero);
                    decimal lineTotal;
                    try
                    {
                        lineTotal = Math.Round(checked(unit * line.Quantity), 2, MidpointRounding.AwayFromZero);
                    }
                    catch (OverflowException)
                    {
                        throw new ValidationAppException("customLines", "Line total exceeds maximum supported amount.");
                    }
                    invoice.Items.Add(new InvoiceItem
                    {
                        ProcedureId = line.ProcedureId,
                        Description = line.Description.Trim(),
                        Quantity = line.Quantity,
                        UnitPrice = unit,
                        LineTotal = lineTotal
                    });
                }
            }

            invoice.RecalculateTotals(taxRate);
            if (request.IssueImmediately)
                invoice.Issue(now);

            _db.Invoices.Add(invoice);
            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateException ex) when (
                ex.InnerException?.Message.Contains("IX_InvoiceItems_TreatmentItemId", StringComparison.OrdinalIgnoreCase) == true ||
                ex.InnerException?.Message.Contains("UX_InvoiceItems_TreatmentItemId_Active", StringComparison.OrdinalIgnoreCase) == true)
            {
                throw new ConflictException("One or more selected treatment items were concurrently billed on another invoice.");
            }
            return invoice.Id;
        }, ct);

        await _audit.LogAsync("InvoiceCreated", nameof(Invoice), invoiceId.ToString(), ct: ct);
        return await GetInvoiceByIdAsync(invoiceId, ct);
    }

    public async Task<InvoiceDto> IssueInvoiceAsync(int id, CancellationToken ct = default)
    {
        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_Billing_PaymentCreate", innerCt);
            var invoice = await _db.Invoices
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == id, innerCt)
                ?? throw new NotFoundException(nameof(Invoice), id);

            invoice.Issue(_dateTime.UtcNow);
            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Invoice was modified concurrently. Please refresh and retry.");
            }
            return true;
        }, ct);

        await _audit.LogAsync("InvoiceIssued", nameof(Invoice), id.ToString(), ct: ct);
        return await GetInvoiceByIdAsync(id, ct);
    }

    public async Task<InvoiceDto> VoidInvoiceAsync(int id, VoidInvoiceRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 300)
            throw new ValidationAppException("reason", "Void reason is required and cannot exceed 300 characters.");

        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_Billing_PaymentCreate", innerCt);
            var invoice = await _db.Invoices
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == id, innerCt)
                ?? throw new NotFoundException(nameof(Invoice), id);

            invoice.VoidInvoice(request.Reason, _dateTime.UtcNow);
            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Invoice was modified concurrently. Please refresh and retry.");
            }
            return true;
        }, ct);

        await _audit.LogAsync("InvoiceVoided", nameof(Invoice), id.ToString(), null, new { request.Reason }, ct: ct);
        return await GetInvoiceByIdAsync(id, ct);
    }

    public async Task<PagedResult<PaymentDto>> ListPaymentsAsync(PagedQuery query, int? invoiceId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default)
    {
        var q = _db.Payments.AsNoTracking().Include(p => p.Invoice).AsQueryable();
        if (invoiceId.HasValue) q = q.Where(p => p.InvoiceId == invoiceId.Value);
        if (fromUtc.HasValue)
        {
            var fromNorm = fromUtc.Value.Kind == DateTimeKind.Local ? fromUtc.Value.ToUniversalTime() : DateTime.SpecifyKind(fromUtc.Value, DateTimeKind.Utc);
            q = q.Where(p => p.PaidAtUtc >= fromNorm);
        }
        if (toUtc.HasValue)
        {
            var toNorm = toUtc.Value.Kind == DateTimeKind.Local ? toUtc.Value.ToUniversalTime() : DateTime.SpecifyKind(toUtc.Value, DateTimeKind.Utc);
            q = q.Where(p => p.PaidAtUtc <= toNorm);
        }
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(p =>
                p.PaymentNumber.ToLower().Contains(s) ||
                p.Invoice.InvoiceNumber.ToLower().Contains(s) ||
                (p.ReferenceNumber != null && p.ReferenceNumber.ToLower().Contains(s)));
        }

        var ordered = query.SortBy?.ToLowerInvariant() == "amount"
            ? (query.SortDescending ? q.OrderByDescending(p => p.Amount) : q.OrderBy(p => p.Amount))
            : (query.SortDescending || string.IsNullOrWhiteSpace(query.SortBy)
                ? q.OrderByDescending(p => p.PaidAtUtc)
                : q.OrderBy(p => p.PaidAtUtc));

        var paged = await ordered.ToPagedResultAsync(query.PageNumber, query.PageSize, ct);
        var pageIds = paged.Items.Select(p => p.Id).ToList();
        var reversedIds = pageIds.Count == 0
            ? new HashSet<int>()
            : await _db.Payments.AsNoTracking()
                .Where(p => p.ReversedPaymentId != null && pageIds.Contains(p.ReversedPaymentId.Value))
                .Select(p => p.ReversedPaymentId!.Value)
                .ToHashSetAsync(ct);

        return new PagedResult<PaymentDto>(
            paged.Items.Select(p => new PaymentDto(
                p.Id, p.PaymentNumber, p.InvoiceId, p.Invoice.InvoiceNumber, p.Amount,
                p.PaymentMethod, p.ReferenceNumber, p.IsReversal, p.ReversedPaymentId, p.PaidAtUtc, p.Notes,
                reversedIds.Contains(p.Id))).ToList(),
            paged.PageNumber,
            paged.PageSize,
            paged.TotalCount,
            paged.TotalPages);
    }

    public async Task<PaymentDto> RecordPaymentAsync(CreatePaymentRequest request, CancellationToken ct = default)
    {
        await _paymentValidator.EnsureValidAsync(request, ct);
        var amount = Math.Round(request.Amount, 2, MidpointRounding.AwayFromZero);
        var now = _dateTime.UtcNow;

        var paymentId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_Billing_PaymentCreate", innerCt);
            var invoice = await _db.Invoices.FirstOrDefaultAsync(i => i.Id == request.InvoiceId, innerCt)
                ?? throw new NotFoundException(nameof(Invoice), request.InvoiceId);

            if (request.InvoiceRowVersion is { Length: > 0 } && !invoice.RowVersion.SequenceEqual(request.InvoiceRowVersion))
                throw new ConflictException("Invoice was updated concurrently. Please refresh balance before paying.");

            invoice.ApplyPayment(amount, now);

            var nextNum = (await _db.Payments.MaxAsync(p => (int?)p.Id, innerCt) ?? 0) + 1;
            var payment = new Payment
            {
                PaymentNumber = $"PAY-{now:yyyy}-{nextNum:D4}",
                InvoiceId = invoice.Id,
                RecordedByUserId = _currentUser.UserIdRequired,
                Amount = amount,
                PaymentMethod = request.PaymentMethod,
                ReferenceNumber = request.ReferenceNumber?.Trim(),
                IsReversal = false,
                PaidAtUtc = now,
                Notes = request.Notes?.Trim()
            };

            _db.Payments.Add(payment);

            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Invoice balance was modified by another payment simultaneously. Please refresh and retry.");
            }
            return payment.Id;
        }, ct);

        await _audit.LogAsync("PaymentRecorded", nameof(Payment), paymentId.ToString(), null, new { request.InvoiceId, amount, request.PaymentMethod }, ct: ct);

        var saved = await _db.Payments.AsNoTracking().Include(p => p.Invoice).FirstAsync(p => p.Id == paymentId, ct);
        return new PaymentDto(
            saved.Id, saved.PaymentNumber, saved.InvoiceId, saved.Invoice.InvoiceNumber,
            saved.Amount, saved.PaymentMethod, saved.ReferenceNumber, saved.IsReversal,
            saved.ReversedPaymentId, saved.PaidAtUtc, saved.Notes);
    }

    public async Task<PaymentDto> ReversePaymentAsync(int paymentId, ReversePaymentRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 250)
            throw new ValidationAppException("reason", "Reversal reason is required and cannot exceed 250 characters.");

        var now = _dateTime.UtcNow;
        var reversalId = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_Billing_PaymentCreate", innerCt);
            var original = await _db.Payments.FirstOrDefaultAsync(p => p.Id == paymentId, innerCt)
                ?? throw new NotFoundException(nameof(Payment), paymentId);

            if (original.IsReversal)
                throw new DomainException("Cannot reverse an already-reversed compensating entry.");

            if (await _db.Payments.AnyAsync(p => p.ReversedPaymentId == paymentId, innerCt))
                throw new ConflictException($"Payment #{original.PaymentNumber} has already been reversed.");

            var invoice = await _db.Invoices.FirstAsync(i => i.Id == original.InvoiceId, innerCt);
            invoice.ApplyReversal(original.Amount, now);

            var nextNum = (await _db.Payments.MaxAsync(p => (int?)p.Id, innerCt) ?? 0) + 1;
            var reversal = new Payment
            {
                PaymentNumber = $"REV-{now:yyyy}-{nextNum:D4}",
                InvoiceId = original.InvoiceId,
                RecordedByUserId = _currentUser.UserIdRequired,
                Amount = -original.Amount,
                PaymentMethod = original.PaymentMethod,
                ReferenceNumber = original.ReferenceNumber,
                IsReversal = true,
                ReversedPaymentId = original.Id,
                PaidAtUtc = now,
                Notes = $"Reversal of {original.PaymentNumber}: {request.Reason.Trim()}"
            };

            _db.Payments.Add(reversal);
            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Invoice or payment was modified concurrently. Please refresh and retry.");
            }
            return reversal.Id;
        }, ct);

        await _audit.LogAsync("PaymentReversed", nameof(Payment), reversalId.ToString(), null, new { originalPaymentId = paymentId, request.Reason }, ct: ct);

        var rev = await _db.Payments.AsNoTracking().Include(p => p.Invoice).FirstAsync(p => p.Id == reversalId, ct);
        return new PaymentDto(
            rev.Id, rev.PaymentNumber, rev.InvoiceId, rev.Invoice.InvoiceNumber,
            rev.Amount, rev.PaymentMethod, rev.ReferenceNumber, rev.IsReversal,
            rev.ReversedPaymentId, rev.PaidAtUtc, rev.Notes);
    }

    private bool IsDoctorOnly() =>
        _currentUser.IsInRole(ClinicRoles.Doctor) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Accountant) &&
        !_currentUser.IsInRole(ClinicRoles.Receptionist);

    private static InvoiceDto MapInvoice(Invoice i, bool isDoctorOnly = false)
    {
        var reversedSet = i.Payments.Where(p => p.ReversedPaymentId != null).Select(p => p.ReversedPaymentId!.Value).ToHashSet();
        return new InvoiceDto(
            i.Id,
            i.InvoiceNumber,
            i.PatientId,
            i.Patient.PatientCode,
            i.Patient.FullName,
            i.TreatmentPlanId,
            i.Status,
            i.SubTotal,
            i.DiscountAmount,
            i.TaxAmount,
            i.TotalAmount,
            i.PaidAmount,
            i.BalanceDue,
            i.IssuedAtUtc,
            i.DueDate,
            i.VoidReason,
            isDoctorOnly ? null : i.Notes,
            i.RowVersion,
            i.CreatedAtUtc,
            i.Items.OrderBy(x => x.Id).Select(x => new InvoiceItemDto(
                x.Id, x.TreatmentItemId, x.ProcedureId, x.Description, x.Quantity, x.UnitPrice, x.LineTotal, x.IsVoided)).ToList(),
            i.Payments.OrderByDescending(p => p.PaidAtUtc).Select(p => new PaymentDto(
                p.Id, p.PaymentNumber, p.InvoiceId, i.InvoiceNumber, p.Amount, p.PaymentMethod, p.ReferenceNumber, p.IsReversal, p.ReversedPaymentId, p.PaidAtUtc, isDoctorOnly ? null : p.Notes, reversedSet.Contains(p.Id))).ToList());
    }
}
