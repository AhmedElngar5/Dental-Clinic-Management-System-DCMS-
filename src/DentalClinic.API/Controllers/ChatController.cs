using System.Security.Cryptography;
using System.Text;
using DentalClinic.API.Extensions;
using DentalClinic.Application.Features.SmartAssistant;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace DentalClinic.API.Controllers;

/// <summary>
/// MediCare Smart Dental Assistant HTTP API.
/// Publicly accessible for dentist discovery and clinic FAQ, while booking and
/// appointment status checks strictly enforce authenticated Patient ClaimsPrincipal identity.
/// </summary>
[ApiController]
[Route("api/chat")]
[AllowAnonymous]
[EnableRateLimiting(ServiceExtensions.ChatRateLimitPolicy)]
public sealed class ChatController : ControllerBase
{
    private const string GuestSessionHeader = "X-Chat-Session-Key";
    private readonly ISmartAssistantService _assistant;

    public ChatController(ISmartAssistantService assistant)
    {
        _assistant = assistant;
    }

    [HttpGet("health")]
    public ActionResult<ChatHealthDto> Health()
    {
        return Ok(_assistant.GetHealth());
    }

    [HttpPost("message")]
    [RequestSizeLimit(32_768)]
    public async Task<ActionResult<ChatTurnResponse>> PostMessage(
        [FromBody] ChatTurnRequest request,
        CancellationToken ct)
    {
        var guestKey = ResolveGuestIsolationKey();
        var response = await _assistant.ProcessTurnAsync(request, guestKey, ct);
        return Ok(response);
    }

    [HttpDelete("conversations/{conversationId}")]
    public IActionResult ClearConversation(string conversationId)
    {
        var guestKey = ResolveGuestIsolationKey();
        var deleted = _assistant.ClearConversation(conversationId, guestKey);
        return deleted ? NoContent() : NotFound();
    }

    private string ResolveGuestIsolationKey()
    {
        var header = Request.Headers[GuestSessionHeader].FirstOrDefault()?.Trim();
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "local";
        var raw = !string.IsNullOrWhiteSpace(header) ? $"{ip}|{header}" : ip;
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexString(hash)[..24];
    }
}
