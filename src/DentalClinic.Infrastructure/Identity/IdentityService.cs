using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Exceptions;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DentalClinic.Infrastructure.Identity;

public class IdentityService : IIdentityService
{
    private const string GenericInvalidCredentialsMessage = "Invalid email or password.";

    // Precomputed dummy password hash (IdentityV3, 210k PBKDF2-HMAC-SHA512) used when user is not found
    // to equalize verification latency and reduce timing-based account enumeration.
    private static readonly ApplicationUser DummyUser = new() { Id = -1, UserName = "dummy@invalid.local", Email = "dummy@invalid.local" };
    private static readonly Lazy<string> DummyPasswordHash = new(() =>
    {
        var hasher = new PasswordHasher<ApplicationUser>(Microsoft.Extensions.Options.Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
            IterationCount = 210_000
        }));
        return hasher.HashPassword(DummyUser, Guid.NewGuid().ToString("N"));
    });

    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<ApplicationRole> _roleManager;
    private readonly IPasswordHasher<ApplicationUser> _passwordHasher;
    private readonly ApplicationDbContext _db;
    private readonly IDateTimeProvider _dateTime;
    private readonly ILogger<IdentityService> _logger;

    public IdentityService(
        UserManager<ApplicationUser> userManager,
        RoleManager<ApplicationRole> roleManager,
        IPasswordHasher<ApplicationUser> passwordHasher,
        ApplicationDbContext db,
        IDateTimeProvider dateTime,
        ILogger<IdentityService> logger)
    {
        _userManager = userManager;
        _roleManager = roleManager;
        _passwordHasher = passwordHasher;
        _db = db;
        _dateTime = dateTime;
        _logger = logger;
    }

    public async Task<(bool Succeeded, IdentityUserSummary? User, string? Error)> ValidateCredentialsAsync(
        string email,
        string password,
        CancellationToken ct = default)
    {
        var user = await _userManager.FindByEmailAsync(email.Trim());
        if (user is null)
        {
            // Timing equalization: perform PBKDF2 verification even when the email does not exist
            _ = _passwordHasher.VerifyHashedPassword(DummyUser, DummyPasswordHash.Value, password);
            return (false, null, GenericInvalidCredentialsMessage);
        }

        if (!user.IsActive)
        {
            _ = _passwordHasher.VerifyHashedPassword(DummyUser, DummyPasswordHash.Value, password);
            _logger.LogWarning("Rejected login attempt for deactivated user Id={UserId}", user.Id);
            return (false, null, GenericInvalidCredentialsMessage);
        }

        if (await _userManager.IsLockedOutAsync(user))
        {
            _ = _passwordHasher.VerifyHashedPassword(DummyUser, DummyPasswordHash.Value, password);
            _logger.LogWarning("Rejected login attempt for locked-out user Id={UserId}", user.Id);
            return (false, null, GenericInvalidCredentialsMessage);
        }

        var valid = await _userManager.CheckPasswordAsync(user, password);
        if (!valid)
        {
            await _userManager.AccessFailedAsync(user);
            return (false, null, GenericInvalidCredentialsMessage);
        }

        await _userManager.ResetAccessFailedCountAsync(user);
        var summary = await BuildSummaryAsync(user, ct);
        return (true, summary, null);
    }

    public async Task<IdentityUserSummary?> GetUserByIdAsync(int userId, CancellationToken ct = default)
    {
        var user = await _userManager.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        return user is null ? null : await BuildSummaryAsync(user, ct);
    }

    public async Task<IReadOnlyList<IdentityUserSummary>> ListUsersAsync(
        string? search,
        string? role,
        bool? isActive,
        CancellationToken ct = default)
    {
        var query = _userManager.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                (u.Email != null && u.Email.ToLower().Contains(term)));
        }

        if (isActive.HasValue)
            query = query.Where(u => u.IsActive == isActive.Value);

        var users = await query.OrderBy(u => u.FullName).ToListAsync(ct);
        var userIds = users.Select(u => u.Id).ToList();
        var doctorLookup = await _db.Doctors.AsNoTracking()
            .Where(d => userIds.Contains(d.UserId))
            .ToDictionaryAsync(d => d.UserId, d => (int?)d.Id, ct);
        var patientLookup = await _db.Patients.AsNoTracking()
            .Where(p => p.UserId != null && userIds.Contains(p.UserId.Value))
            .ToDictionaryAsync(p => p.UserId!.Value, p => (int?)p.Id, ct);

        var roleRows = await (
            from ur in _db.UserRoles.AsNoTracking()
            join r in _db.Roles.AsNoTracking() on ur.RoleId equals r.Id
            where userIds.Contains(ur.UserId) && r.Name != null
            select new { ur.UserId, RoleName = r.Name! }
        ).ToListAsync(ct);

        var rolesLookup = roleRows
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.RoleName).OrderBy(n => n).ToList());

        var results = new List<IdentityUserSummary>(users.Count);
        foreach (var user in users)
        {
            var roles = rolesLookup.GetValueOrDefault(user.Id, []);
            if (!string.IsNullOrWhiteSpace(role) && !roles.Contains(role, StringComparer.OrdinalIgnoreCase))
                continue;

            doctorLookup.TryGetValue(user.Id, out var doctorId);
            patientLookup.TryGetValue(user.Id, out var patientId);
            results.Add(new IdentityUserSummary(
                user.Id,
                user.Email ?? string.Empty,
                user.FullName,
                user.IsActive,
                roles,
                doctorId,
                user.CreatedAtUtc,
                user.SecurityStamp,
                patientId));
        }

        return results;
    }

    public async Task<IdentityUserSummary> CreateUserAsync(
        string email,
        string fullName,
        string password,
        IEnumerable<string> roles,
        CancellationToken ct = default)
    {
        var normalizedEmail = email.Trim();
        var roleList = roles.Select(r => r.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (roleList.Count == 0)
            throw new ValidationAppException("roles", "At least one role must be assigned.");

        var existingRoleNames = (await _roleManager.Roles.AsNoTracking()
            .Where(r => r.Name != null)
            .Select(r => r.Name!)
            .ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (var r in roleList)
        {
            if (!existingRoleNames.Contains(r))
                throw new ValidationAppException("roles", $"Role '{r}' does not exist.");
        }

        var existing = await _userManager.FindByEmailAsync(normalizedEmail);
        if (existing is not null)
            throw new ConflictException($"A user with email '{normalizedEmail}' already exists.");

        var user = new ApplicationUser
        {
            UserName = normalizedEmail,
            Email = normalizedEmail,
            EmailConfirmed = true,
            FullName = fullName.Trim(),
            IsActive = true,
            CreatedAtUtc = _dateTime.UtcNow
        };

        var createResult = await _userManager.CreateAsync(user, password);
        EnsureIdentitySucceeded(createResult);

        var roleResult = await _userManager.AddToRolesAsync(user, roleList);
        EnsureIdentitySucceeded(roleResult);

        return await BuildSummaryAsync(user, ct);
    }

    public async Task SetUserActiveAsync(int userId, bool isActive, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException(nameof(ApplicationUser), userId);

        if (!isActive && await _userManager.IsInRoleAsync(user, ClinicRoles.Admin))
        {
            var activeAdminCount = await CountActiveUsersInRoleAsync(ClinicRoles.Admin, ct);
            if (user.IsActive && activeAdminCount <= 1)
                throw new ConflictException("Cannot deactivate the last active clinic Admin.");
        }

        user.IsActive = isActive;
        var res = await _userManager.UpdateAsync(user);
        EnsureIdentitySucceeded(res);

        if (!isActive)
        {
            // Rotate security stamp so all existing JWTs are invalidated immediately
            await _userManager.UpdateSecurityStampAsync(user);

            var activeTokens = await _db.RefreshTokens
                .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
                .ToListAsync(ct);
            var now = _dateTime.UtcNow;
            foreach (var token in activeTokens)
                token.RevokedAtUtc = now;

            // Keep linked Doctor profile synchronized on deactivation
            var doc = await _db.Doctors.FirstOrDefaultAsync(d => d.UserId == userId, ct);
            if (doc is not null)
                doc.IsActive = false;

            await _db.SaveChangesAsync(ct);
        }
    }

    public async Task UpdateUserRolesAsync(int userId, IEnumerable<string> roles, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException(nameof(ApplicationUser), userId);

        var requestedRoles = roles.Select(r => r.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (requestedRoles.Count == 0)
            throw new ValidationAppException("roles", "At least one role is required.");

        var existingRoleNames = (await _roleManager.Roles.AsNoTracking()
            .Where(r => r.Name != null)
            .Select(r => r.Name!)
            .ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (var r in requestedRoles)
        {
            if (!existingRoleNames.Contains(r))
                throw new ValidationAppException("roles", $"Role '{r}' does not exist.");
        }

        var currentRoles = await _userManager.GetRolesAsync(user);
        if (currentRoles.Contains(ClinicRoles.Admin) && !requestedRoles.Contains(ClinicRoles.Admin, StringComparer.OrdinalIgnoreCase))
        {
            var activeAdmins = await CountActiveUsersInRoleAsync(ClinicRoles.Admin, ct);
            if (user.IsActive && activeAdmins <= 1)
                throw new ConflictException("Cannot remove Admin role from the last active clinic Admin.");
        }

        var removeRes = await _userManager.RemoveFromRolesAsync(user, currentRoles);
        EnsureIdentitySucceeded(removeRes);

        var addRes = await _userManager.AddToRolesAsync(user, requestedRoles);
        EnsureIdentitySucceeded(addRes);

        // Rotate security stamp & revoke refresh tokens so role changes take effect immediately
        await _userManager.UpdateSecurityStampAsync(user);
        var activeTokens = await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ToListAsync(ct);
        var now = _dateTime.UtcNow;
        foreach (var token in activeTokens)
            token.RevokedAtUtc = now;
        await _db.SaveChangesAsync(ct);
    }

    public async Task ChangeOwnPasswordAsync(int userId, string currentPassword, string newPassword, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException(nameof(ApplicationUser), userId);

        if (await _userManager.IsLockedOutAsync(user))
            throw new UnauthorizedException("Account temporarily locked due to repeated failed attempts. Try again later.");

        var result = await _userManager.ChangePasswordAsync(user, currentPassword, newPassword);
        if (!result.Succeeded)
        {
            if (result.Errors.Any(e => string.Equals(e.Code, "PasswordMismatch", StringComparison.Ordinal)))
            {
                await _userManager.AccessFailedAsync(user);
            }
            EnsureIdentitySucceeded(result);
        }

        await _userManager.ResetAccessFailedCountAsync(user);

        var activeTokens = await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ToListAsync(ct);
        var now = _dateTime.UtcNow;
        foreach (var token in activeTokens)
            token.RevokedAtUtc = now;

        await _db.SaveChangesAsync(ct);
    }

    public async Task AdminResetPasswordAsync(int userId, string newPassword, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException(nameof(ApplicationUser), userId);

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);
        var result = await _userManager.ResetPasswordAsync(user, token, newPassword);
        EnsureIdentitySucceeded(result);

        var activeTokens = await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ToListAsync(ct);
        var now = _dateTime.UtcNow;
        foreach (var rt in activeTokens)
            rt.RevokedAtUtc = now;

        await _db.SaveChangesAsync(ct);
    }

    public async Task<bool> UserExistsInRoleAsync(int userId, string role, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        return user is not null && await _userManager.IsInRoleAsync(user, role);
    }

    public async Task<int> CountActiveUsersInRoleAsync(string role, CancellationToken ct = default)
    {
        var usersInRole = await _userManager.GetUsersInRoleAsync(role);
        return usersInRole.Count(u => u.IsActive);
    }

    public async Task DeleteUserAsync(int userId, CancellationToken ct = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        if (user is not null)
        {
            await _userManager.DeleteAsync(user);
        }
    }

    private async Task<IdentityUserSummary> BuildSummaryAsync(ApplicationUser user, CancellationToken ct)
    {
        var roles = (await _userManager.GetRolesAsync(user)).ToList();
        var doctorId = await _db.Doctors.AsNoTracking()
            .Where(d => d.UserId == user.Id)
            .Select(d => (int?)d.Id)
            .FirstOrDefaultAsync(ct);
        var patientId = await _db.Patients.AsNoTracking()
            .Where(p => p.UserId == user.Id)
            .Select(p => (int?)p.Id)
            .FirstOrDefaultAsync(ct);

        return new IdentityUserSummary(
            user.Id,
            user.Email ?? string.Empty,
            user.FullName,
            user.IsActive,
            roles,
            doctorId,
            user.CreatedAtUtc,
            user.SecurityStamp,
            patientId);
    }

    private static void EnsureIdentitySucceeded(IdentityResult result)
    {
        if (result.Succeeded)
            return;

        var errors = result.Errors
            .GroupBy(e => e.Code)
            .ToDictionary(g => g.Key, g => g.Select(e => e.Description).ToArray());
        throw new ValidationAppException(errors);
    }
}
