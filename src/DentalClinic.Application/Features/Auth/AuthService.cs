using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Auth;

public sealed record LoginRequest(string Email, string Password);
public sealed record RegisterPatientRequest(
    string FullName,
    string Email,
    string Phone,
    string Password,
    string ConfirmPassword,
    DateOnly? DateOfBirth = null,
    Gender? Gender = null);
public sealed record RefreshTokenRequest(string RefreshToken);
public sealed record LogoutRequest(string RefreshToken);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAtUtc,
    IdentityUserSummary User);

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(6).MaximumLength(128);
    }
}

public sealed class RegisterPatientRequestValidator : AbstractValidator<RegisterPatientRequest>
{
    public RegisterPatientRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(150);
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(30)
            .Matches(@"^\+?[0-9\s\-\(\)]{7,20}$").WithMessage("Phone number must contain 7 to 20 valid phone characters.");
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8).MaximumLength(128);
        RuleFor(x => x.ConfirmPassword).NotEmpty()
            .Equal(x => x.Password).WithMessage("Passwords do not match.");
        RuleFor(x => x.DateOfBirth)
            .LessThanOrEqualTo(DateOnly.FromDateTime(DateTime.UtcNow))
            .When(x => x.DateOfBirth.HasValue)
            .WithMessage("Date of birth cannot be in the future.");
        RuleFor(x => x.Gender)
            .IsInEnum()
            .When(x => x.Gender.HasValue);
    }
}

public sealed class RefreshTokenRequestValidator : AbstractValidator<RefreshTokenRequest>
{
    public RefreshTokenRequestValidator()
    {
        RuleFor(x => x.RefreshToken).NotEmpty().MaximumLength(512);
    }
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty();
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(8).MaximumLength(128);
    }
}

public interface IAuthService
{
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthResponse> RegisterPatientAsync(RegisterPatientRequest request, CancellationToken ct = default);
    Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request, CancellationToken ct = default);
    Task LogoutAsync(LogoutRequest request, CancellationToken ct = default);
    Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default);
}

public class AuthService : IAuthService
{
    private readonly IIdentityService _identity;
    private readonly IJwtTokenService _jwt;
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IAuditService _audit;
    private readonly IValidator<LoginRequest> _loginValidator;
    private readonly IValidator<RegisterPatientRequest> _registerValidator;
    private readonly IValidator<RefreshTokenRequest> _refreshValidator;
    private readonly IValidator<ChangePasswordRequest> _changePwValidator;

    public AuthService(
        IIdentityService identity,
        IJwtTokenService jwt,
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IAuditService audit,
        IValidator<LoginRequest> loginValidator,
        IValidator<RegisterPatientRequest> registerValidator,
        IValidator<RefreshTokenRequest> refreshValidator,
        IValidator<ChangePasswordRequest> changePwValidator)
    {
        _identity = identity;
        _jwt = jwt;
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _audit = audit;
        _loginValidator = loginValidator;
        _registerValidator = registerValidator;
        _refreshValidator = refreshValidator;
        _changePwValidator = changePwValidator;
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        await _loginValidator.EnsureValidAsync(request, ct);

        var (succeeded, user, error) = await _identity.ValidateCredentialsAsync(request.Email, request.Password, ct);
        if (!succeeded || user is null)
        {
            await _audit.LogAsync("LoginFailed", "ApplicationUser", request.Email.Trim(), null, new { reason = error }, null, ct);
            throw new UnauthorizedException(error ?? "Invalid credentials.");
        }

        var auth = await IssueTokenPairAsync(user, Guid.NewGuid(), ct);
        await _audit.LogAsync("LoginSuccess", "ApplicationUser", user.Id.ToString(), null, new { roles = user.Roles }, user.Id, ct);
        return auth;
    }

    public async Task<AuthResponse> RegisterPatientAsync(RegisterPatientRequest request, CancellationToken ct = default)
    {
        await _registerValidator.EnsureValidAsync(request, ct);

        var trimmedName = request.FullName.Trim();
        var trimmedEmail = request.Email.Trim();
        var trimmedPhone = request.Phone.Trim();
        var nameParts = trimmedName.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        var firstName = nameParts[0].Length > 80 ? nameParts[0][..80] : nameParts[0];
        var lastName = nameParts.Length > 1
            ? (nameParts[1].Length > 80 ? nameParts[1][..80] : nameParts[1])
            : "-";

        // Role is strictly locked server-side to ClinicRoles.Patient (never user-selectable)
        var createdUser = await _identity.CreateUserAsync(
            trimmedEmail,
            trimmedName,
            request.Password,
            [ClinicRoles.Patient],
            ct);

        Patient createdPatient;
        try
        {
            createdPatient = await _db.ExecuteInTransactionAsync(async innerCt =>
            {
                await _db.AcquireNamedLockAsync("DCMS_CodeGen_Patient", innerCt);
                var nextNumber = (await _db.Patients.MaxAsync(p => (int?)p.Id, innerCt) ?? 0) + 1;

                var patient = new Patient
                {
                    UserId = createdUser.Id,
                    PatientCode = $"PAT-{nextNumber:D4}",
                    FirstName = firstName,
                    LastName = lastName,
                    DateOfBirth = request.DateOfBirth ?? new DateOnly(1995, 1, 1),
                    Gender = request.Gender ?? Gender.Male,
                    Phone = trimmedPhone,
                    Email = trimmedEmail,
                    IsActive = true
                };

                _db.Patients.Add(patient);
                await _db.SaveChangesAsync(innerCt);
                return patient;
            }, ct);
        }
        catch
        {
            await _identity.DeleteUserAsync(createdUser.Id, ct);
            throw;
        }

        var linkedUser = await _identity.GetUserByIdAsync(createdUser.Id, ct)
            ?? createdUser with { PatientId = createdPatient.Id };

        var auth = await IssueTokenPairAsync(linkedUser, Guid.NewGuid(), ct);
        await _audit.LogAsync(
            "PatientSelfRegistered",
            nameof(Patient),
            createdPatient.Id.ToString(),
            null,
            new { createdPatient.PatientCode, userId = linkedUser.Id },
            linkedUser.Id,
            ct);
        return auth;
    }

    public async Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request, CancellationToken ct = default)
    {
        await _refreshValidator.EnsureValidAsync(request, ct);

        var hash = _jwt.HashToken(request.RefreshToken);
        var now = _dateTime.UtcNow;

        var tokenMeta = await _db.RefreshTokens.AsNoTracking()
            .Where(t => t.TokenHash == hash)
            .Select(t => new { t.TokenFamilyId })
            .FirstOrDefaultAsync(ct)
            ?? throw new UnauthorizedException("Invalid refresh token.");

        var replayDetected = false;
        int replayTokenId = 0;
        int replayUserId = 0;

        var authResponse = await _db.ExecuteInTransactionAsync<AuthResponse?>(async innerCt =>
        {
            await _db.AcquireNamedLockAsync($"DCMS_RefreshToken_{tokenMeta.TokenFamilyId}", innerCt);

            var existing = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, innerCt)
                ?? throw new UnauthorizedException("Invalid refresh token.");

            // Replay detection: reusing an already rotated/revoked token invalidates the entire family
            if (existing.IsRevoked)
            {
                var familyTokens = await _db.RefreshTokens
                    .Where(t => t.TokenFamilyId == existing.TokenFamilyId && t.RevokedAtUtc == null)
                    .ToListAsync(innerCt);

                foreach (var ft in familyTokens)
                    ft.RevokedAtUtc = now;

                await _db.SaveChangesAsync(innerCt);
                replayDetected = true;
                replayTokenId = existing.Id;
                replayUserId = existing.UserId;
                return null;
            }

            if (existing.IsExpired(now))
                throw new UnauthorizedException("Refresh token has expired.");

            var user = await _identity.GetUserByIdAsync(existing.UserId, innerCt);
            if (user is null || !user.IsActive)
                throw new UnauthorizedException("User account is inactive or no longer exists.");

            var newRawToken = _jwt.GenerateOpaqueRefreshToken();
            var newHash = _jwt.HashToken(newRawToken);

            existing.RevokedAtUtc = now;
            existing.ReplacedByTokenHash = newHash;

            _db.RefreshTokens.Add(new RefreshToken
            {
                UserId = user.Id,
                TokenHash = newHash,
                TokenFamilyId = existing.TokenFamilyId,
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddDays(_jwt.RefreshTokenDays),
                CreatedByIp = _currentUser.IpAddress
            });

            await _db.SaveChangesAsync(innerCt);
            var (accessToken, expiresAt) = _jwt.GenerateAccessToken(user);
            return new AuthResponse(accessToken, newRawToken, expiresAt, user);
        }, ct);

        if (replayDetected || authResponse is null)
        {
            await _audit.LogAsync("RefreshTokenReuseDetected", "RefreshToken", replayTokenId.ToString(), null, new { familyId = tokenMeta.TokenFamilyId }, replayUserId, ct);
            throw new UnauthorizedException("Refresh token reuse detected. Session family has been revoked.");
        }

        return authResponse;
    }

    public async Task LogoutAsync(LogoutRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            return;

        var hash = _jwt.HashToken(request.RefreshToken);
        var userId = _currentUser.UserIdRequired;
        var token = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token is not null && token.UserId == userId && !token.IsRevoked)
        {
            token.RevokedAtUtc = _dateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
        }

        await _audit.LogAsync("Logout", "ApplicationUser", _currentUser.UserId?.ToString(), ct: ct);
    }

    public async Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default)
    {
        await _changePwValidator.EnsureValidAsync(request, ct);
        var userId = _currentUser.UserIdRequired;
        await _identity.ChangeOwnPasswordAsync(userId, request.CurrentPassword, request.NewPassword, ct);
        await _audit.LogAsync("PasswordChanged", "ApplicationUser", userId.ToString(), ct: ct);
    }

    private async Task<AuthResponse> IssueTokenPairAsync(IdentityUserSummary user, Guid familyId, CancellationToken ct)
    {
        var now = _dateTime.UtcNow;
        var rawRefresh = _jwt.GenerateOpaqueRefreshToken();
        var refreshHash = _jwt.HashToken(rawRefresh);

        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = refreshHash,
            TokenFamilyId = familyId,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddDays(_jwt.RefreshTokenDays),
            CreatedByIp = _currentUser.IpAddress
        });

        await _db.SaveChangesAsync(ct);
        var (accessToken, expiresAt) = _jwt.GenerateAccessToken(user);
        return new AuthResponse(accessToken, rawRefresh, expiresAt, user);
    }
}
