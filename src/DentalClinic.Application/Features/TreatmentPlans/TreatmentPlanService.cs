using DentalClinic.Application.Common;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.TreatmentPlans;

// ── Procedure Catalog DTOs & Service ───────────────────────────
public sealed record ProcedureDto(
    int Id,
    string Code,
    string Name,
    ProcedureCategory Category,
    int DefaultDurationMinutes,
    decimal DefaultPrice,
    bool RequiresTooth,
    bool RequiresSurface,
    bool IsActive);

public sealed record UpsertProcedureRequest(
    string Code,
    string Name,
    ProcedureCategory Category,
    int DefaultDurationMinutes,
    decimal DefaultPrice,
    bool RequiresTooth,
    bool RequiresSurface,
    bool IsActive = true);

public interface IProcedureService
{
    Task<IReadOnlyList<ProcedureDto>> ListAsync(string? search, ProcedureCategory? category, bool? isActive, CancellationToken ct = default);
    Task<ProcedureDto> CreateAsync(UpsertProcedureRequest request, CancellationToken ct = default);
    Task<ProcedureDto> UpdateAsync(int id, UpsertProcedureRequest request, CancellationToken ct = default);
}

public class ProcedureService : IProcedureService
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditService _audit;
    private readonly IDentalKnowledgeBase _knowledgeBase;

    public ProcedureService(IApplicationDbContext db, IAuditService audit, IDentalKnowledgeBase knowledgeBase)
    {
        _db = db;
        _audit = audit;
        _knowledgeBase = knowledgeBase;
    }

    public async Task<IReadOnlyList<ProcedureDto>> ListAsync(string? search, ProcedureCategory? category, bool? isActive, CancellationToken ct = default)
    {
        var q = _db.Procedures.AsNoTracking();
        if (category.HasValue) q = q.Where(p => p.Category == category.Value);
        if (isActive.HasValue) q = q.Where(p => p.IsActive == isActive.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(p => p.Name.ToLower().Contains(s) || p.Code.ToLower().Contains(s));
        }

        return await q.OrderBy(p => p.Category).ThenBy(p => p.Name)
            .Select(p => new ProcedureDto(
                p.Id, p.Code, p.Name, p.Category, p.DefaultDurationMinutes, p.DefaultPrice,
                p.RequiresTooth, p.RequiresSurface, p.IsActive))
            .ToListAsync(ct);
    }

    public async Task<ProcedureDto> CreateAsync(UpsertProcedureRequest request, CancellationToken ct = default)
    {
        ValidateProcedure(request);
        var code = request.Code.Trim().ToUpperInvariant();
        if (await _db.Procedures.AnyAsync(p => p.Code == code, ct))
            throw new ConflictException($"Procedure code '{code}' already exists.");

        var entity = new Procedure
        {
            Code = code,
            Name = request.Name.Trim(),
            Category = request.Category,
            DefaultDurationMinutes = request.DefaultDurationMinutes,
            DefaultPrice = Math.Round(request.DefaultPrice, 2, MidpointRounding.AwayFromZero),
            RequiresTooth = request.RequiresTooth,
            RequiresSurface = request.RequiresSurface,
            IsActive = request.IsActive
        };
        _db.Procedures.Add(entity);
        await _db.SaveChangesAsync(ct);
        _knowledgeBase.Invalidate();
        await _audit.LogAsync("ProcedureCreated", nameof(Procedure), entity.Id.ToString(), ct: ct);

        return new ProcedureDto(entity.Id, entity.Code, entity.Name, entity.Category, entity.DefaultDurationMinutes, entity.DefaultPrice, entity.RequiresTooth, entity.RequiresSurface, entity.IsActive);
    }

    public async Task<ProcedureDto> UpdateAsync(int id, UpsertProcedureRequest request, CancellationToken ct = default)
    {
        ValidateProcedure(request);
        var entity = await _db.Procedures.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundException(nameof(Procedure), id);

        var code = request.Code.Trim().ToUpperInvariant();
        if (await _db.Procedures.AnyAsync(p => p.Id != id && p.Code == code, ct))
            throw new ConflictException($"Procedure code '{code}' belongs to another procedure.");

        entity.Code = code;
        entity.Name = request.Name.Trim();
        entity.Category = request.Category;
        entity.DefaultDurationMinutes = request.DefaultDurationMinutes;
        entity.DefaultPrice = Math.Round(request.DefaultPrice, 2, MidpointRounding.AwayFromZero);
        entity.RequiresTooth = request.RequiresTooth;
        entity.RequiresSurface = request.RequiresSurface;
        entity.IsActive = request.IsActive;

        await _db.SaveChangesAsync(ct);
        _knowledgeBase.Invalidate();
        await _audit.LogAsync("ProcedureUpdated", nameof(Procedure), entity.Id.ToString(), ct: ct);

        return new ProcedureDto(entity.Id, entity.Code, entity.Name, entity.Category, entity.DefaultDurationMinutes, entity.DefaultPrice, entity.RequiresTooth, entity.RequiresSurface, entity.IsActive);
    }

    private static void ValidateProcedure(UpsertProcedureRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Code) || request.Code.Trim().Length > 30)
            throw new ValidationAppException("code", "Procedure code is required and cannot exceed 30 characters.");
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 150)
            throw new ValidationAppException("name", "Procedure name is required and cannot exceed 150 characters.");
        if (!Enum.IsDefined(request.Category))
            throw new ValidationAppException("category", "Invalid procedure category.");
        if (request.DefaultDurationMinutes <= 0)
            throw new ValidationAppException("defaultDurationMinutes", "Duration must be positive.");
        if (request.DefaultPrice < 0m)
            throw new ValidationAppException("defaultPrice", "Default price cannot be negative.");
    }
}

// ── Treatment Plans DTOs & Service ─────────────────────────────
public sealed record TreatmentItemDto(
    int Id,
    int ProcedureId,
    string ProcedureCode,
    string ProcedureNameSnapshot,
    int? AssignedDoctorId,
    string? AssignedDoctorName,
    byte? ToothNumber,
    string? Surfaces,
    decimal UnitPrice,
    decimal DiscountAmount,
    decimal NetPrice,
    int PriorityOrder,
    TreatmentItemStatus Status,
    bool IsInvoiced,
    DateTime? CompletedAtUtc,
    string? Notes);

public sealed record TreatmentPlanDto(
    int Id,
    string PlanNumber,
    int PatientId,
    string PatientCode,
    string PatientName,
    int DoctorId,
    string DoctorName,
    string Title,
    string? ClinicalNotes,
    TreatmentPlanStatus Status,
    decimal TotalEstimatedAmount,
    decimal CompletionPercentage,
    DateTime CreatedAtUtc,
    DateTime? CompletedAtUtc,
    byte[] RowVersion,
    IReadOnlyList<TreatmentItemDto> Items);

public sealed record TreatmentItemInput(
    int ProcedureId,
    int? AssignedDoctorId,
    byte? ToothNumber,
    string? Surfaces,
    decimal? CustomPrice,
    decimal DiscountAmount = 0m,
    int PriorityOrder = 1,
    string? Notes = null);

public sealed record CreateTreatmentPlanRequest(
    int PatientId,
    string Title,
    string? ClinicalNotes,
    TreatmentPlanStatus InitialStatus,
    IReadOnlyList<TreatmentItemInput> Items);

public sealed record UpdateTreatmentPlanRequest(
    string Title,
    string? ClinicalNotes,
    TreatmentPlanStatus Status,
    IReadOnlyList<TreatmentItemInput>? NewItemsToAdd,
    byte[]? RowVersion);

public sealed record UpdateTreatmentItemStatusRequest(TreatmentItemStatus Status, string? Notes);

public sealed class CreateTreatmentPlanValidator : AbstractValidator<CreateTreatmentPlanRequest>
{
    public CreateTreatmentPlanValidator()
    {
        RuleFor(x => x.PatientId).GreaterThan(0);
        RuleFor(x => x.Title).NotEmpty().MaximumLength(150);
        RuleFor(x => x.ClinicalNotes).MaximumLength(1000);
        RuleFor(x => x.InitialStatus).IsInEnum();
        RuleFor(x => x.Items).NotNull().NotEmpty().WithMessage("At least one procedure item is required.");
        RuleForEach(x => x.Items).ChildRules(i =>
        {
            i.RuleFor(x => x.ProcedureId).GreaterThan(0);
            i.RuleFor(x => x.Surfaces).MaximumLength(10);
            i.RuleFor(x => x.Notes).MaximumLength(500);
            i.RuleFor(x => x.DiscountAmount).GreaterThanOrEqualTo(0m);
        });
    }
}

public interface ITreatmentPlanService
{
    Task<PagedResult<TreatmentPlanDto>> ListAsync(PagedQuery query, int? patientId, int? doctorId, TreatmentPlanStatus? status, CancellationToken ct = default);
    Task<TreatmentPlanDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<TreatmentPlanDto> CreateAsync(CreateTreatmentPlanRequest request, CancellationToken ct = default);
    Task<TreatmentPlanDto> UpdateAsync(int id, UpdateTreatmentPlanRequest request, CancellationToken ct = default);
    Task<TreatmentPlanDto> UpdateItemStatusAsync(int planId, int itemId, UpdateTreatmentItemStatusRequest request, CancellationToken ct = default);
}

public class TreatmentPlanService : ITreatmentPlanService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<CreateTreatmentPlanRequest> _validator;

    public TreatmentPlanService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<CreateTreatmentPlanRequest> validator)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _validator = validator;
    }

    public async Task<PagedResult<TreatmentPlanDto>> ListAsync(
        PagedQuery query,
        int? patientId,
        int? doctorId,
        TreatmentPlanStatus? status,
        CancellationToken ct = default)
    {
        var q = _db.TreatmentPlans.AsNoTracking()
            .Include(tp => tp.Patient)
            .Include(tp => tp.Doctor)
            .Include(tp => tp.Items).ThenInclude(i => i.Procedure)
            .Include(tp => tp.Items).ThenInclude(i => i.AssignedDoctor)
            .AsQueryable();

        if (IsPatientOnly())
        {
            var ownPatientId = _currentUser.PatientId
                ?? throw new ForbiddenException("Your account is not linked to an active patient profile.");
            if (patientId.HasValue && patientId.Value != ownPatientId)
                throw new ForbiddenException("Patients may only access their own dental treatment plans.");
            patientId = ownPatientId;
        }

        if (patientId.HasValue) q = q.Where(tp => tp.PatientId == patientId.Value);
        if (doctorId.HasValue) q = q.Where(tp => tp.DoctorId == doctorId.Value);
        if (status.HasValue) q = q.Where(tp => tp.Status == status.Value);

        bool isAccountantOnly = IsAccountantOnly();
        bool isReceptionistOnly = IsReceptionistOnly();
        if (isAccountantOnly)
        {
            // Accountants see approved/in-progress/completed billable plans only (no drafts/proposed/cancelled)
            q = q.Where(tp => tp.Status == TreatmentPlanStatus.Approved
                           || tp.Status == TreatmentPlanStatus.InProgress
                           || tp.Status == TreatmentPlanStatus.Completed);
        }
        else if (isReceptionistOnly)
        {
            q = q.Where(tp => tp.Status != TreatmentPlanStatus.Draft);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(tp =>
                tp.PlanNumber.ToLower().Contains(s) ||
                tp.Title.ToLower().Contains(s) ||
                (tp.Patient.FirstName + " " + tp.Patient.LastName).ToLower().Contains(s) ||
                tp.Patient.PatientCode.ToLower().Contains(s));
        }

        var ordered = query.SortBy?.ToLowerInvariant() == "title"
            ? (query.SortDescending ? q.OrderByDescending(tp => tp.Title) : q.OrderBy(tp => tp.Title))
            : (query.SortDescending || string.IsNullOrWhiteSpace(query.SortBy)
                ? q.OrderByDescending(tp => tp.CreatedAtUtc)
                : q.OrderBy(tp => tp.CreatedAtUtc));

        var paged = await ordered
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);

        var itemIds = paged.Items.SelectMany(tp => tp.Items.Select(i => i.Id)).ToList();
        var invoicedIds = await _db.InvoiceItems.AsNoTracking()
            .Where(ii => ii.TreatmentItemId != null && !ii.IsVoided && itemIds.Contains(ii.TreatmentItemId.Value))
            .Select(ii => ii.TreatmentItemId!.Value)
            .ToHashSetAsync(ct);

        bool redactClinical = isAccountantOnly || isReceptionistOnly;
        return new PagedResult<TreatmentPlanDto>(
            paged.Items.Select(tp => MapDto(tp, invoicedIds, redactClinical)).ToList(),
            paged.PageNumber,
            paged.PageSize,
            paged.TotalCount,
            paged.TotalPages);
    }

    public async Task<TreatmentPlanDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var tp = await _db.TreatmentPlans.AsNoTracking()
            .Include(x => x.Patient)
            .Include(x => x.Doctor)
            .Include(x => x.Items).ThenInclude(i => i.Procedure)
            .Include(x => x.Items).ThenInclude(i => i.AssignedDoctor)
            .FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new NotFoundException(nameof(TreatmentPlan), id);

        if (IsPatientOnly() && _currentUser.PatientId != tp.PatientId)
            throw new ForbiddenException("Patients may only access their own dental treatment plans.");

        bool isAccountantOnly = IsAccountantOnly();
        bool isReceptionistOnly = IsReceptionistOnly();
        if (isAccountantOnly && tp.Status is TreatmentPlanStatus.Draft or TreatmentPlanStatus.Proposed or TreatmentPlanStatus.Cancelled)
            throw new ForbiddenException("Accountants may only view approved, active, or completed treatment plans.");
        if (isReceptionistOnly && tp.Status == TreatmentPlanStatus.Draft)
            throw new ForbiddenException("Receptionists may not view draft treatment plans.");

        var itemIds = tp.Items.Select(i => i.Id).ToList();
        var invoicedIds = await _db.InvoiceItems.AsNoTracking()
            .Where(ii => ii.TreatmentItemId != null && !ii.IsVoided && itemIds.Contains(ii.TreatmentItemId.Value))
            .Select(ii => ii.TreatmentItemId!.Value)
            .ToHashSetAsync(ct);

        return MapDto(tp, invoicedIds, isAccountantOnly || isReceptionistOnly);
    }

    public async Task<TreatmentPlanDto> CreateAsync(CreateTreatmentPlanRequest request, CancellationToken ct = default)
    {
        await _validator.EnsureValidAsync(request, ct);
        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors may create treatment plans.");

        if (!await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct))
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        if (!await _db.Patients.AnyAsync(p => p.Id == request.PatientId && p.IsActive, ct))
            throw new NotFoundException("Active Patient", request.PatientId);

        var now = _dateTime.UtcNow;
        var plan = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_CodeGen_TreatmentPlan", innerCt);
            var nextNum = (await _db.TreatmentPlans.MaxAsync(tp => (int?)tp.Id, innerCt) ?? 0) + 1;

            var created = new TreatmentPlan
            {
                PlanNumber = $"TP-{now:yyyy}-{nextNum:D4}",
                PatientId = request.PatientId,
                DoctorId = doctorId,
                Title = request.Title.Trim(),
                ClinicalNotes = request.ClinicalNotes?.Trim(),
                Status = request.InitialStatus is TreatmentPlanStatus.Draft or TreatmentPlanStatus.Proposed or TreatmentPlanStatus.Approved
                    ? request.InitialStatus
                    : TreatmentPlanStatus.Proposed
            };

            await AddValidatedItemsAsync(created, request.Items, doctorId, innerCt);

            _db.TreatmentPlans.Add(created);
            await _db.SaveChangesAsync(innerCt);
            return created;
        }, ct);

        await _audit.LogAsync("TreatmentPlanCreated", nameof(TreatmentPlan), plan.Id.ToString(), null, new { plan.PlanNumber, request.PatientId }, ct: ct);

        return await GetByIdAsync(plan.Id, ct);
    }

    public async Task<TreatmentPlanDto> UpdateAsync(int id, UpdateTreatmentPlanRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 150)
            throw new ValidationAppException("title", "Treatment plan title is required and cannot exceed 150 characters.");
        if (request.ClinicalNotes is { Length: > 1000 })
            throw new ValidationAppException("clinicalNotes", "Clinical notes cannot exceed 1000 characters.");
        if (!Enum.IsDefined(request.Status))
            throw new ValidationAppException("status", "Invalid treatment plan status.");

        if (request.Status == TreatmentPlanStatus.Cancelled && request.NewItemsToAdd is { Count: > 0 })
            throw new ValidationAppException("newItemsToAdd", "Cannot add new items while cancelling a treatment plan.");

        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors may modify treatment plans.");

        if (!await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct))
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            if (request.Status == TreatmentPlanStatus.Cancelled)
                await _db.AcquireNamedLockAsync("DCMS_Billing_InvoiceCreate", innerCt);

            var plan = await _db.TreatmentPlans
                .Include(tp => tp.Items)
                .FirstOrDefaultAsync(tp => tp.Id == id, innerCt)
                ?? throw new NotFoundException(nameof(TreatmentPlan), id);

            if (plan.DoctorId != doctorId)
                throw new ForbiddenException("Only the authoring doctor may modify this treatment plan.");

            if (request.RowVersion is { Length: > 0 } && !plan.RowVersion.SequenceEqual(request.RowVersion))
                throw new ConflictException("Treatment plan was modified concurrently. Refresh and retry.");

            if (plan.Status == TreatmentPlanStatus.Cancelled)
                throw new ConflictException("Cancelled treatment plans cannot be edited.");

            plan.Title = request.Title.Trim();
            plan.ClinicalNotes = request.ClinicalNotes?.Trim();
            if (request.Status == TreatmentPlanStatus.Cancelled)
            {
                var planItemIds = plan.Items.Select(i => i.Id).ToList();
                var hasActiveBilledItems = planItemIds.Count > 0 && await _db.InvoiceItems.AsNoTracking()
                    .AnyAsync(ii => ii.TreatmentItemId != null && !ii.IsVoided && planItemIds.Contains(ii.TreatmentItemId.Value), innerCt);
                if (hasActiveBilledItems)
                    throw new ConflictException("Cannot cancel a treatment plan that has items on an active invoice. Void the invoice first.");

                plan.Status = TreatmentPlanStatus.Cancelled;
                foreach (var item in plan.Items.Where(i => i.Status != TreatmentItemStatus.Completed))
                {
                    item.Status = TreatmentItemStatus.Cancelled;
                }
            }
            else if (request.Status == TreatmentPlanStatus.Completed && plan.Status != TreatmentPlanStatus.Completed)
            {
                var active = plan.Items.Where(i => i.Status != TreatmentItemStatus.Cancelled).ToList();
                if (active.Count == 0 || active.Any(i => i.Status != TreatmentItemStatus.Completed))
                    throw new DomainException("Cannot mark a treatment plan Completed while active procedures remain incomplete.");
                plan.Status = TreatmentPlanStatus.Completed;
                plan.CompletedAtUtc ??= _dateTime.UtcNow;
            }
            else if (plan.Status != TreatmentPlanStatus.Completed)
            {
                plan.Status = request.Status;
            }

            if (request.NewItemsToAdd is { Count: > 0 })
            {
                await AddValidatedItemsAsync(plan, request.NewItemsToAdd, doctorId, innerCt);
                plan.RecalculateStatus(_dateTime.UtcNow);
            }

            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Treatment plan was modified concurrently. Please refresh and retry.");
            }
            return true;
        }, ct);

        await _audit.LogAsync("TreatmentPlanUpdated", nameof(TreatmentPlan), id.ToString(), ct: ct);
        return await GetByIdAsync(id, ct);
    }

    public async Task<TreatmentPlanDto> UpdateItemStatusAsync(
        int planId,
        int itemId,
        UpdateTreatmentItemStatusRequest request,
        CancellationToken ct = default)
    {
        if (!Enum.IsDefined(request.Status))
            throw new ValidationAppException("status", "Invalid treatment item status.");
        if (request.Notes is { Length: > 500 })
            throw new ValidationAppException("notes", "Item notes cannot exceed 500 characters.");

        var doctorId = _currentUser.DoctorId
            ?? throw new ForbiddenException("Only authenticated Doctors may update procedure progress.");

        if (!await _db.Doctors.AsNoTracking().AnyAsync(d => d.Id == doctorId && d.IsActive, ct))
            throw new ForbiddenException("Your doctor profile is currently inactive. Contact the clinic administrator.");

        var now = _dateTime.UtcNow;
        await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            if (request.Status == TreatmentItemStatus.Cancelled)
                await _db.AcquireNamedLockAsync("DCMS_Billing_InvoiceCreate", innerCt);

            var plan = await _db.TreatmentPlans
                .Include(tp => tp.Items)
                .FirstOrDefaultAsync(tp => tp.Id == planId, innerCt)
                ?? throw new NotFoundException(nameof(TreatmentPlan), planId);

            var item = plan.Items.FirstOrDefault(i => i.Id == itemId)
                ?? throw new NotFoundException(nameof(TreatmentItem), itemId);

            if (plan.DoctorId != doctorId && item.AssignedDoctorId != doctorId)
                throw new ForbiddenException("Only the authoring or assigned doctor may update this treatment procedure.");

            if (plan.Status == TreatmentPlanStatus.Cancelled)
                throw new ConflictException("Cannot update procedures on a cancelled treatment plan.");

            if (request.Status == TreatmentItemStatus.Cancelled)
            {
                var isBilled = await _db.InvoiceItems.AsNoTracking()
                    .AnyAsync(ii => ii.TreatmentItemId == itemId && !ii.IsVoided, innerCt);
                if (isBilled)
                    throw new ConflictException("Cannot cancel a treatment item that is billed on an active invoice. Void the invoice first.");
            }

            item.Status = request.Status;
            if (request.Notes is not null)
                item.Notes = request.Notes.Trim();

            item.CompletedAtUtc = request.Status == TreatmentItemStatus.Completed ? now : null;
            plan.RecalculateStatus(now);

            try
            {
                await _db.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new ConflictException("Treatment item was modified concurrently. Please refresh and retry.");
            }
            return true;
        }, ct);

        await _audit.LogAsync("TreatmentItemStatusUpdated", nameof(TreatmentItem), itemId.ToString(), null, new { request.Status }, ct: ct);

        return await GetByIdAsync(planId, ct);
    }

    private async Task AddValidatedItemsAsync(TreatmentPlan plan, IReadOnlyList<TreatmentItemInput> inputs, int defaultDoctorId, CancellationToken ct)
    {
        var procIds = inputs.Select(i => i.ProcedureId).Distinct().ToList();
        var procMap = await _db.Procedures.AsNoTracking()
            .Where(p => procIds.Contains(p.Id) && p.IsActive)
            .ToDictionaryAsync(p => p.Id, ct);

        var explicitDoctorIds = inputs
            .Where(i => i.AssignedDoctorId.HasValue)
            .Select(i => i.AssignedDoctorId!.Value)
            .Distinct()
            .ToList();
        var validDoctorIds = explicitDoctorIds.Count == 0
            ? new HashSet<int>()
            : await _db.Doctors.AsNoTracking()
                .Where(d => explicitDoctorIds.Contains(d.Id) && d.IsActive)
                .Select(d => d.Id)
                .ToHashSetAsync(ct);

        var currentConditions = await _db.ToothConditions.AsNoTracking()
            .Where(tc => tc.PatientId == plan.PatientId && tc.IsCurrent)
            .ToListAsync(ct);

        foreach (var input in inputs)
        {
            if (input.Surfaces is { Length: > 10 })
                throw new ValidationAppException("surfaces", "Surfaces cannot exceed 10 characters.");
            if (input.Notes is { Length: > 500 })
                throw new ValidationAppException("notes", "Item notes cannot exceed 500 characters.");
            if (input.AssignedDoctorId.HasValue && !validDoctorIds.Contains(input.AssignedDoctorId.Value))
                throw new NotFoundException("Active Doctor", input.AssignedDoctorId.Value);
            if (!procMap.TryGetValue(input.ProcedureId, out var proc))
                throw new NotFoundException("Active Procedure", input.ProcedureId);

            if (proc.RequiresTooth && !input.ToothNumber.HasValue)
                throw new ValidationAppException("toothNumber", $"Procedure '{proc.Name}' requires a valid FDI tooth number.");

            string? normalizedSurfaces = null;
            if (input.ToothNumber.HasValue)
            {
                FdiToothCatalog.GetRequired(input.ToothNumber.Value);
                if (!string.IsNullOrWhiteSpace(input.Surfaces))
                {
                    normalizedSurfaces = FdiToothCatalog.ParseSurfaces(input.ToothNumber.Value, input.Surfaces).Normalized;
                }
                else if (proc.RequiresSurface)
                {
                    throw new ValidationAppException("surfaces", $"Procedure '{proc.Name}' requires at least one tooth surface (M/O/I/D/B/L).");
                }

                // BR-17: Guard against planning restorative/endodontic work on missing/extracted teeth
                bool isMissingOrExtracted = currentConditions.Any(tc =>
                    tc.ToothNumber == input.ToothNumber.Value &&
                    tc.ConditionType is ToothConditionType.Missing or ToothConditionType.Extracted);

                if (isMissingOrExtracted && proc.Category is not (ProcedureCategory.Prosthodontics or ProcedureCategory.Diagnostic))
                {
                    throw new DomainException($"Tooth #{input.ToothNumber.Value} is currently marked Missing/Extracted and cannot receive '{proc.Name}' ({proc.Category}).");
                }
            }

            var unitPrice = Math.Round(input.CustomPrice ?? proc.DefaultPrice, 2, MidpointRounding.AwayFromZero);
            var discount = Math.Round(input.DiscountAmount, 2, MidpointRounding.AwayFromZero);
            if (unitPrice < 0m || discount < 0m || discount > unitPrice)
                throw new ValidationAppException("price", "Unit price and discount must be non-negative and discount cannot exceed unit price.");

            plan.Items.Add(new TreatmentItem
            {
                ProcedureId = proc.Id,
                AssignedDoctorId = input.AssignedDoctorId ?? defaultDoctorId,
                ToothNumber = input.ToothNumber,
                Surfaces = normalizedSurfaces,
                ProcedureNameSnapshot = proc.Name, // BR-18 snapshot
                UnitPrice = unitPrice,
                DiscountAmount = discount,
                PriorityOrder = input.PriorityOrder < 1 ? 1 : input.PriorityOrder,
                Status = TreatmentItemStatus.Planned,
                Notes = input.Notes?.Trim()
            });
        }
    }

    private bool IsPatientOnly() =>
        _currentUser.IsInRole(ClinicRoles.Patient) &&
        !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));

    private bool IsAccountantOnly() =>
        _currentUser.IsInRole(ClinicRoles.Accountant) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Doctor);

    private bool IsReceptionistOnly() =>
        _currentUser.IsInRole(ClinicRoles.Receptionist) &&
        !_currentUser.IsInRole(ClinicRoles.Admin) &&
        !_currentUser.IsInRole(ClinicRoles.Doctor) &&
        !_currentUser.IsInRole(ClinicRoles.Accountant);

    private static TreatmentPlanDto MapDto(TreatmentPlan tp, HashSet<int> invoicedIds, bool redactClinical = false) =>
        new(
            tp.Id,
            tp.PlanNumber,
            tp.PatientId,
            tp.Patient.PatientCode,
            tp.Patient.FullName,
            tp.DoctorId,
            tp.Doctor.FullName,
            tp.Title,
            redactClinical ? null : tp.ClinicalNotes,
            tp.Status,
            tp.TotalEstimatedAmount,
            tp.CompletionPercentage,
            tp.CreatedAtUtc,
            tp.CompletedAtUtc,
            tp.RowVersion,
            tp.Items.OrderBy(i => i.PriorityOrder).ThenBy(i => i.Id).Select(i => new TreatmentItemDto(
                i.Id,
                i.ProcedureId,
                i.Procedure.Code,
                i.ProcedureNameSnapshot,
                i.AssignedDoctorId,
                i.AssignedDoctor?.FullName,
                i.ToothNumber,
                i.Surfaces,
                i.UnitPrice,
                i.DiscountAmount,
                i.NetPrice,
                i.PriorityOrder,
                i.Status,
                invoicedIds.Contains(i.Id),
                i.CompletedAtUtc,
                redactClinical ? null : i.Notes)).ToList());
}
