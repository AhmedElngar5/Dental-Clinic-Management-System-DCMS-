using DentalClinic.API.Extensions;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly ICurrentUserService _currentUser;
    private readonly IIdentityService _identity;

    public AuthController(IAuthService authService, ICurrentUserService currentUser, IIdentityService identity)
    {
        _authService = authService;
        _currentUser = currentUser;
        _identity = identity;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(ServiceExtensions.AuthRateLimitPolicy)]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken ct) =>
        Ok(await _authService.LoginAsync(request, ct));

    [HttpPost("register-patient")]
    [AllowAnonymous]
    [EnableRateLimiting(ServiceExtensions.AuthRateLimitPolicy)]
    public async Task<ActionResult<AuthResponse>> RegisterPatient([FromBody] RegisterPatientRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _authService.RegisterPatientAsync(request, ct));

    [HttpPost("refresh-token")]
    [AllowAnonymous]
    [EnableRateLimiting(ServiceExtensions.AuthRateLimitPolicy)]
    public async Task<ActionResult<AuthResponse>> RefreshToken([FromBody] RefreshTokenRequest request, CancellationToken ct) =>
        Ok(await _authService.RefreshTokenAsync(request, ct));

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout([FromBody] LogoutRequest request, CancellationToken ct)
    {
        await _authService.LogoutAsync(request, ct);
        return NoContent();
    }

    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting(ServiceExtensions.AuthRateLimitPolicy)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken ct)
    {
        await _authService.ChangePasswordAsync(request, ct);
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<IdentityUserSummary>> Me(CancellationToken ct)
    {
        var user = await _identity.GetUserByIdAsync(_currentUser.UserIdRequired, ct);
        if (user is null || !user.IsActive)
            throw new UnauthorizedException("User account is inactive or no longer exists.");
        return Ok(user);
    }
}
