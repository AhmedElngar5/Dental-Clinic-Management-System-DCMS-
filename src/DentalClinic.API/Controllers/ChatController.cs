using System.Security.Cryptography;
using System.Text;
using DentalClinic.API.Extensions;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace DentalClinic.API.Controllers;

/// <summary>
/// MediCare Role-Aware Smart Dental Assistant HTTP API.
/// Server resolves the active mode (Guest, Patient, Doctor, or Disabled) strictly from
/// the verified JWT ClaimsPrincipal — never from frontend parameters or request bodies.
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

    [HttpGet("session-info")]
    public ActionResult<ChatSessionInfoDto> SessionInfo([FromQuery] string? lang = null)
    {
        return Ok(_assistant.GetSessionInfo(lang));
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
        if (!deleted)
            throw new NotFoundException("Conversation", conversationId);
        return NoContent();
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
