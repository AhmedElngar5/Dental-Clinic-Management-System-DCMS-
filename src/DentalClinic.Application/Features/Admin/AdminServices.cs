using DentalClinic.Application.Common;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Admin;

// ── Users ──────────────────────────────────────────────────────
public sealed record CreateUserRequest(string Email, string FullName, string Password, IReadOnlyList<string> Roles);
public sealed record SetUserActiveRequest(bool IsActive);
public sealed record UpdateUserRolesRequest(IReadOnlyList<string> Roles);
public sealed record AdminResetPasswordRequest(string NewPassword);

public sealed class CreateUserRequestValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8).MaximumLength(128);
        RuleFor(x => x.Roles).NotEmpty().Must(r => r.All(role => ClinicRoles.All.Contains(role, StringComparer.OrdinalIgnoreCase)))
            .WithMessage($"Allowed roles: {string.Join(", ", ClinicRoles.All)}.");
    }
}

public interface IUserManagementService
{
    Task<IReadOnlyList<IdentityUserSummary>> ListUsersAsync(string? search, string? role, bool? isActive, CancellationToken ct = default);
    Task<IdentityUserSummary> GetUserByIdAsync(int userId, CancellationToken ct = default);
    Task<IdentityUserSummary> CreateUserAsync(CreateUserRequest request, CancellationToken ct = default);
    Task SetUserActiveAsync(int userId, SetUserActiveRequest request, CancellationToken ct = default);
    Task UpdateUserRolesAsync(int userId, UpdateUserRolesRequest request, CancellationToken ct = default);
    Task ResetPasswordAsync(int userId, AdminResetPasswordRequest request, CancellationToken ct = default);
}

public class UserManagementService : IUserManagementService
{
    private readonly IIdentityService _identity;
    private readonly IAuditService _audit;
    private readonly IValidator<CreateUserRequest> _validator;

    public UserManagementService(IIdentityService identity, IAuditService audit, IValidator<CreateUserRequest> validator)
    {
        _identity = identity;
        _audit = audit;
        _validator = validator;
    }

    public Task<IReadOnlyList<IdentityUserSummary>> ListUsersAsync(string? search, string? role, bool? isActive, CancellationToken ct = default) =>
        _identity.ListUsersAsync(search, role, isActive, ct);

    public async Task<IdentityUserSummary> GetUserByIdAsync(int userId, CancellationToken ct = default) =>
        await _identity.GetUserByIdAsync(userId, ct) ?? throw new NotFoundException("User", userId);

    public async Task<IdentityUserSummary> CreateUserAsync(CreateUserRequest request, CancellationToken ct = default)
    {
        await _validator.EnsureValidAsync(request, ct);
        var created = await _identity.CreateUserAsync(request.Email, request.FullName, request.Password, request.Roles, ct);
        await _audit.LogAsync("UserCreated", "ApplicationUser", created.Id.ToString(), null, new { created.Email, created.Roles }, ct: ct);
        return created;
    }

    public async Task SetUserActiveAsync(int userId, SetUserActiveRequest request, CancellationToken ct = default)
    {
        await _identity.SetUserActiveAsync(userId, request.IsActive, ct);
        await _audit.LogAsync("UserStatusChanged", "ApplicationUser", userId.ToString(), null, new { request.IsActive }, ct: ct);
    }

    public async Task UpdateUserRolesAsync(int userId, UpdateUserRolesRequest request, CancellationToken ct = default)
    {
        await _identity.UpdateUserRolesAsync(userId, request.Roles, ct);
        await _audit.LogAsync("UserRolesUpdated", "ApplicationUser", userId.ToString(), null, new { request.Roles }, ct: ct);
    }

    public async Task ResetPasswordAsync(int userId, AdminResetPasswordRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 8)
            throw new ValidationAppException("newPassword", "New password must be at least 8 characters.");

        await _identity.AdminResetPasswordAsync(userId, request.NewPassword, ct);
        await _audit.LogAsync("AdminPasswordReset", "ApplicationUser", userId.ToString(), ct: ct);
    }
}

// ── Employees ──────────────────────────────────────────────────
public sealed record EmployeeDto(
    int Id,
    int? UserId,
    string EmployeeCode,
    string FullName,
    string JobTitle,
    string Phone,
    string? Email,
    DateOnly HireDate,
    decimal BaseSalary,
    bool IsActive,
    DateTime CreatedAtUtc);

public sealed record UpsertEmployeeRequest(
    int? UserId,
    string FullName,
    string JobTitle,
    string Phone,
    string? Email,
    DateOnly HireDate,
    decimal BaseSalary,
    bool IsActive = true);

public sealed class UpsertEmployeeRequestValidator : AbstractValidator<UpsertEmployeeRequest>
{
    public UpsertEmployeeRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.JobTitle).NotEmpty().MaximumLength(80);
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(30);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email)).MaximumLength(150);
        RuleFor(x => x.BaseSalary).GreaterThanOrEqualTo(0m).LessThanOrEqualTo(10_000_000m).PrecisionScale(18, 2, true);
    }
}

public interface IEmployeeService
{
    Task<PagedResult<EmployeeDto>> ListAsync(PagedQuery query, bool? isActive, CancellationToken ct = default);
    Task<EmployeeDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<EmployeeDto> CreateAsync(UpsertEmployeeRequest request, CancellationToken ct = default);
    Task<EmployeeDto> UpdateAsync(int id, UpsertEmployeeRequest request, CancellationToken ct = default);
}

public class EmployeeService : IEmployeeService
{
    private readonly IApplicationDbContext _db;
    private readonly IIdentityService _identity;
    private readonly IAuditService _audit;
    private readonly IValidator<UpsertEmployeeRequest> _validator;

    public EmployeeService(
        IApplicationDbContext db,
        IIdentityService identity,
        IAuditService audit,
        IValidator<UpsertEmployeeRequest> validator)
    {
        _db = db;
        _identity = identity;
        _audit = audit;
        _validator = validator;
    }

    public async Task<PagedResult<EmployeeDto>> ListAsync(PagedQuery query, bool? isActive, CancellationToken ct = default)
    {
        var q = _db.Employees.AsNoTracking();
        if (isActive.HasValue)
            q = q.Where(e => e.IsActive == isActive.Value);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var s = query.Search.Trim().ToLower();
            q = q.Where(e =>
                e.FullName.ToLower().Contains(s) ||
                e.EmployeeCode.ToLower().Contains(s) ||
                e.JobTitle.ToLower().Contains(s) ||
                e.Phone.Contains(s));
        }

        return await q
            .OrderBy(e => e.FullName)
            .Select(e => new EmployeeDto(
                e.Id, e.UserId, e.EmployeeCode, e.FullName, e.JobTitle,
                e.Phone, e.Email, e.HireDate, e.BaseSalary, e.IsActive, e.CreatedAtUtc))
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);
    }

    public async Task<EmployeeDto> GetByIdAsync(int id, CancellationToken ct = default) =>
        await _db.Employees.AsNoTracking()
            .Where(e => e.Id == id)
            .Select(e => new EmployeeDto(
                e.Id, e.UserId, e.EmployeeCode, e.FullName, e.JobTitle,
                e.Phone, e.Email, e.HireDate, e.BaseSalary, e.IsActive, e.CreatedAtUtc))
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException(nameof(Employee), id);

    public async Task<EmployeeDto> CreateAsync(UpsertEmployeeRequest request, CancellationToken ct = default)
    {
        await _validator.EnsureValidAsync(request, ct);
        await ValidateUserLinkAsync(request.UserId, null, ct);

        var entity = await _db.ExecuteInTransactionAsync(async innerCt =>
        {
            await _db.AcquireNamedLockAsync("DCMS_CodeGen_Employee", innerCt);
            var nextNum = (await _db.Employees.MaxAsync(e => (int?)e.Id, innerCt) ?? 0) + 1;
            var created = new Employee
            {
                UserId = request.UserId,
                EmployeeCode = $"EMP-{nextNum:D3}",
                FullName = request.FullName.Trim(),
                JobTitle = request.JobTitle.Trim(),
                Phone = request.Phone.Trim(),
                Email = request.Email?.Trim(),
                HireDate = request.HireDate,
                BaseSalary = Math.Round(request.BaseSalary, 2, MidpointRounding.AwayFromZero),
                IsActive = request.IsActive
            };

            _db.Employees.Add(created);
            await _db.SaveChangesAsync(innerCt);
            return created;
        }, ct);

        await _audit.LogAsync("EmployeeCreated", nameof(Employee), entity.Id.ToString(), null, new { entity.EmployeeCode, entity.JobTitle }, ct: ct);

        return await GetByIdAsync(entity.Id, ct);
    }

    public async Task<EmployeeDto> UpdateAsync(int id, UpsertEmployeeRequest request, CancellationToken ct = default)
    {
        await _validator.EnsureValidAsync(request, ct);
        var entity = await _db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException(nameof(Employee), id);

        await ValidateUserLinkAsync(request.UserId, id, ct);

        entity.UserId = request.UserId;
        entity.FullName = request.FullName.Trim();
        entity.JobTitle = request.JobTitle.Trim();
        entity.Phone = request.Phone.Trim();
        entity.Email = request.Email?.Trim();
        entity.HireDate = request.HireDate;
        entity.BaseSalary = Math.Round(request.BaseSalary, 2, MidpointRounding.AwayFromZero);
        entity.IsActive = request.IsActive;

        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("EmployeeUpdated", nameof(Employee), entity.Id.ToString(), ct: ct);
        return await GetByIdAsync(entity.Id, ct);
    }

    private async Task ValidateUserLinkAsync(int? userId, int? excludeEmployeeId, CancellationToken ct)
    {
        if (!userId.HasValue) return;
        _ = await _identity.GetUserByIdAsync(userId.Value, ct)
            ?? throw new NotFoundException("User", userId.Value);

        var alreadyLinked = await _db.Employees.AnyAsync(
            e => e.UserId == userId.Value && (!excludeEmployeeId.HasValue || e.Id != excludeEmployeeId.Value), ct);
        if (alreadyLinked)
            throw new ConflictException($"User #{userId.Value} is already linked to another employee record.");
    }
}

// ── Clinic Settings, Operatories & Audit Logs ──────────────────
public sealed record ClinicSettingsDto(
    int Id,
    string ClinicName,
    string Phone,
    string? Email,
    string Address,
    string? TaxRegistrationNumber,
    string TimeZoneId,
    int DefaultSlotMinutes,
    string CurrencyCode,
    decimal DefaultTaxRatePercent);

public sealed record UpdateClinicSettingsRequest(
    string ClinicName,
    string Phone,
    string? Email,
    string Address,
    string? TaxRegistrationNumber,
    string TimeZoneId,
    int DefaultSlotMinutes,
    string CurrencyCode,
    decimal DefaultTaxRatePercent);

public sealed record OperatoryDto(int Id, string RoomCode, string Name, bool IsActive);
public sealed record UpsertOperatoryRequest(string RoomCode, string Name, bool IsActive = true);

public sealed record AuditLogDto(
    long Id,
    int? UserId,
    string Action,
    string EntityName,
    string? EntityId,
    string? OldValuesJson,
    string? NewValuesJson,
    string? IpAddress,
    string? CorrelationId,
    DateTime TimestampUtc);

public interface IClinicAdminService
{
    Task<ClinicSettingsDto> GetSettingsAsync(CancellationToken ct = default);
    Task<ClinicSettingsDto> UpdateSettingsAsync(UpdateClinicSettingsRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<OperatoryDto>> ListOperatoriesAsync(bool? isActive, CancellationToken ct = default);
    Task<OperatoryDto> CreateOperatoryAsync(UpsertOperatoryRequest request, CancellationToken ct = default);
    Task<OperatoryDto> UpdateOperatoryAsync(int id, UpsertOperatoryRequest request, CancellationToken ct = default);
    Task<PagedResult<AuditLogDto>> GetAuditLogsAsync(PagedQuery query, string? action, string? entityName, int? userId, CancellationToken ct = default);
}

public class ClinicAdminService : IClinicAdminService
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditService _audit;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IDentalKnowledgeBase _knowledgeBase;

    public ClinicAdminService(
        IApplicationDbContext db,
        IAuditService audit,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IDentalKnowledgeBase knowledgeBase)
    {
        _db = db;
        _audit = audit;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _knowledgeBase = knowledgeBase;
    }

    public async Task<ClinicSettingsDto> GetSettingsAsync(CancellationToken ct = default)
    {
        var s = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);

        bool isPatientOnly = _currentUser.IsInRole(ClinicRoles.Patient) &&
                             !ClinicRoles.Staff.Any(r => _currentUser.IsInRole(r));

        return new ClinicSettingsDto(
            s.Id,
            s.ClinicName,
            s.Phone,
            isPatientOnly ? null : s.Email,
            s.Address,
            isPatientOnly ? null : s.TaxRegistrationNumber,
            s.TimeZoneId,
            s.DefaultSlotMinutes,
            s.CurrencyCode,
            isPatientOnly ? 0m : s.DefaultTaxRatePercent);
    }

    public async Task<ClinicSettingsDto> UpdateSettingsAsync(UpdateClinicSettingsRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.ClinicName) || request.ClinicName.Trim().Length > 150)
            throw new ValidationAppException("clinicName", "Clinic name is required and cannot exceed 150 characters.");
        if (string.IsNullOrWhiteSpace(request.Phone) || request.Phone.Trim().Length > 30)
            throw new ValidationAppException("phone", "Phone is required and cannot exceed 30 characters.");
        if (string.IsNullOrWhiteSpace(request.Address) || request.Address.Trim().Length > 300)
            throw new ValidationAppException("address", "Address is required and cannot exceed 300 characters.");
        if (!string.IsNullOrWhiteSpace(request.Email) && (request.Email.Trim().Length > 150 || !request.Email.Contains('@')))
            throw new ValidationAppException("email", "Email must be a valid address and cannot exceed 150 characters.");
        if (request.TaxRegistrationNumber is { Length: > 50 })
            throw new ValidationAppException("taxRegistrationNumber", "Tax registration number cannot exceed 50 characters.");
        if (string.IsNullOrWhiteSpace(request.CurrencyCode) || request.CurrencyCode.Trim().Length > 10)
            throw new ValidationAppException("currencyCode", "Currency code is required and cannot exceed 10 characters.");
        if (request.DefaultSlotMinutes is <= 0 or > 120)
            throw new ValidationAppException("defaultSlotMinutes", "Slot minutes must be between 1 and 120.");
        if (request.DefaultTaxRatePercent is < 0 or > 100 || decimal.Round(request.DefaultTaxRatePercent, 2) != request.DefaultTaxRatePercent)
            throw new ValidationAppException("defaultTaxRatePercent", "Tax rate percent must be between 0 and 100 with at most 2 decimal places.");

        try
        {
            _ = TimeZoneInfo.FindSystemTimeZoneById(request.TimeZoneId);
        }
        catch (TimeZoneNotFoundException)
        {
            throw new ValidationAppException("timeZoneId", $"Invalid time zone identifier '{request.TimeZoneId}'.");
        }

        var s = await _db.ClinicSettings.OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);

        s.ClinicName = request.ClinicName.Trim();
        s.Phone = request.Phone.Trim();
        s.Email = request.Email?.Trim();
        s.Address = request.Address.Trim();
        s.TaxRegistrationNumber = request.TaxRegistrationNumber?.Trim();
        s.TimeZoneId = request.TimeZoneId.Trim();
        s.DefaultSlotMinutes = request.DefaultSlotMinutes;
        s.CurrencyCode = request.CurrencyCode.Trim().ToUpperInvariant();
        s.DefaultTaxRatePercent = Math.Round(request.DefaultTaxRatePercent, 2, MidpointRounding.AwayFromZero);

        await _db.SaveChangesAsync(ct);
        _knowledgeBase.Invalidate();
        await _audit.LogAsync("ClinicSettingsUpdated", nameof(ClinicSettings), s.Id.ToString(), ct: ct);
        return await GetSettingsAsync(ct);
    }

    public async Task<IReadOnlyList<OperatoryDto>> ListOperatoriesAsync(bool? isActive, CancellationToken ct = default)
    {
        var q = _db.Operatories.AsNoTracking();
        if (isActive.HasValue) q = q.Where(o => o.IsActive == isActive.Value);
        return await q.OrderBy(o => o.RoomCode)
            .Select(o => new OperatoryDto(o.Id, o.RoomCode, o.Name, o.IsActive))
            .ToListAsync(ct);
    }

    public async Task<OperatoryDto> CreateOperatoryAsync(UpsertOperatoryRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.RoomCode) || request.RoomCode.Trim().Length > 20 ||
            string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 60)
            throw new ValidationAppException("operatory", "Room code (max 20) and name (max 60) are required.");

        var settings = await _db.ClinicSettings.OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);

        var code = request.RoomCode.Trim().ToUpperInvariant();
        var name = request.Name.Trim();
        if (await _db.Operatories.AnyAsync(o => o.RoomCode == code || o.Name == name, ct))
            throw new ConflictException("An operatory with the same code or name already exists.");

        var op = new Operatory
        {
            ClinicSettingsId = settings.Id,
            RoomCode = code,
            Name = name,
            IsActive = request.IsActive
        };
        _db.Operatories.Add(op);
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("OperatoryCreated", nameof(Operatory), op.Id.ToString(), ct: ct);
        return new OperatoryDto(op.Id, op.RoomCode, op.Name, op.IsActive);
    }

    public async Task<OperatoryDto> UpdateOperatoryAsync(int id, UpsertOperatoryRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.RoomCode) || request.RoomCode.Trim().Length > 20 ||
            string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 60)
            throw new ValidationAppException("operatory", "Room code (max 20) and name (max 60) are required.");

        var op = await _db.Operatories.FirstOrDefaultAsync(o => o.Id == id, ct)
            ?? throw new NotFoundException(nameof(Operatory), id);

        var code = request.RoomCode.Trim().ToUpperInvariant();
        var name = request.Name.Trim();
        if (await _db.Operatories.AnyAsync(o => o.Id != id && (o.RoomCode == code || o.Name == name), ct))
            throw new ConflictException("Another operatory already uses this code or name.");

        if (op.IsActive && !request.IsActive)
        {
            var hasFutureBookings = await _db.Appointments.AnyAsync(a =>
                a.OperatoryId == id &&
                a.StartAtUtc >= _dateTime.UtcNow &&
                a.Status != AppointmentStatus.Cancelled &&
                a.Status != AppointmentStatus.NoShow &&
                a.Status != AppointmentStatus.Rejected &&
                a.Status != AppointmentStatus.Completed, ct);
            if (hasFutureBookings)
                throw new ConflictException("Cannot deactivate an operatory that has future active appointments. Reassign or cancel them first.");
        }

        op.RoomCode = code;
        op.Name = name;
        op.IsActive = request.IsActive;
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("OperatoryUpdated", nameof(Operatory), op.Id.ToString(), ct: ct);
        return new OperatoryDto(op.Id, op.RoomCode, op.Name, op.IsActive);
    }

    public async Task<PagedResult<AuditLogDto>> GetAuditLogsAsync(
        PagedQuery query,
        string? action,
        string? entityName,
        int? userId,
        CancellationToken ct = default)
    {
        var q = _db.AuditLogs.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(action))
            q = q.Where(a => a.Action == action.Trim());
        if (!string.IsNullOrWhiteSpace(entityName))
            q = q.Where(a => a.EntityName == entityName.Trim());
        if (userId.HasValue)
            q = q.Where(a => a.UserId == userId.Value);

        return await q.OrderByDescending(a => a.TimestampUtc)
            .Select(a => new AuditLogDto(
                a.Id, a.UserId, a.Action, a.EntityName, a.EntityId,
                a.OldValuesJson, a.NewValuesJson, a.IpAddress, a.CorrelationId, a.TimestampUtc))
            .ToPagedResultAsync(query.PageNumber, query.PageSize, ct);
    }
}
