using DentalClinic.Application.Common;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Exceptions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Auth;

public sealed record LoginRequest(string Email, string Password);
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

    public async Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request, CancellationToken ct = default)
    {
        await _refreshValidator.EnsureValidAsync(request, ct);

        var hash = _jwt.HashToken(request.RefreshToken);
        var now = _dateTime.UtcNow;

        var existing = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct)
            ?? throw new UnauthorizedException("Invalid refresh token.");

        // Replay detection: reusing an already rotated/revoked token invalidates the entire family
        if (existing.IsRevoked)
        {
            var familyTokens = await _db.RefreshTokens
                .Where(t => t.TokenFamilyId == existing.TokenFamilyId && t.RevokedAtUtc == null)
                .ToListAsync(ct);

            foreach (var ft in familyTokens)
                ft.RevokedAtUtc = now;

            await _db.SaveChangesAsync(ct);
            await _audit.LogAsync("RefreshTokenReuseDetected", "RefreshToken", existing.Id.ToString(), null, new { familyId = existing.TokenFamilyId }, existing.UserId, ct);
            throw new UnauthorizedException("Refresh token reuse detected. Session family has been revoked.");
        }

        if (existing.IsExpired(now))
            throw new UnauthorizedException("Refresh token has expired.");

        var user = await _identity.GetUserByIdAsync(existing.UserId, ct);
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

        await _db.SaveChangesAsync(ct);
        var (accessToken, expiresAt) = _jwt.GenerateAccessToken(user);
        return new AuthResponse(accessToken, newRawToken, expiresAt, user);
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
