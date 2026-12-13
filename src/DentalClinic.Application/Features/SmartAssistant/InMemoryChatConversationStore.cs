using DentalClinic.Domain.Exceptions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace DentalClinic.Application.Features.SmartAssistant;

/// <summary>
/// Server-side ownership-enforced conversation store backed by IMemoryCache.
/// Isolates authenticated users and guest sessions, expires abandoned booking drafts,
/// and tracks booking idempotency keys to prevent duplicate appointment creation on retries.
/// </summary>
public sealed class InMemoryChatConversationStore : IChatConversationStore
{
    private const string ConvPrefix = "dcms_chat_conv:";
    private const string IdemPrefix = "dcms_chat_idem:";

    private readonly IMemoryCache _cache;
    private readonly GeminiOptions _options;

    public InMemoryChatConversationStore(IMemoryCache cache, IOptions<GeminiOptions> options)
    {
        _cache = cache;
        _options = options.Value;
    }

    public ConversationSession GetOrCreate(
        string? conversationId,
        int? ownerUserId,
        string? ownerGuestKey,
        string defaultLanguage,
        DateTime utcNow)
    {
        if (!string.IsNullOrWhiteSpace(conversationId))
        {
            var trimmed = conversationId.Trim();
            if (_cache.TryGetValue<ConversationSession>($"{ConvPrefix}{trimmed}", out var existing) && existing is not null)
            {
                EnsureOwnership(existing, ownerUserId, ownerGuestKey);

                // Clean up expired slot offers & abandoned booking drafts automatically
                existing.OfferedSlots.RemoveAll(s => s.ExpiresAtUtc <= utcNow);
                if (existing.PendingBooking is not null && existing.PendingBooking.ExpiresAtUtc <= utcNow)
                {
                    existing.PendingBooking = null;
                    if (existing.Stage == "AwaitingConfirmation")
                        existing.Stage = "Idle";
                }

                return existing;
            }
        }

        var session = new ConversationSession
        {
            ConversationId = $"conv_{Guid.NewGuid():N}",
            OwnerUserId = ownerUserId,
            OwnerGuestKey = ownerUserId.HasValue ? null : ownerGuestKey,
            Language = defaultLanguage,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };
        Save(session, utcNow);
        return session;
    }

    public void Save(ConversationSession session, DateTime utcNow)
    {
        session.UpdatedAtUtc = utcNow;

        var maxHistory = Math.Clamp(_options.MaxConversationTurns * 2, 6, 40);
        if (session.History.Count > maxHistory)
        {
            session.History.RemoveRange(0, session.History.Count - maxHistory);
        }

        var ttl = TimeSpan.FromMinutes(Math.Clamp(_options.ConversationTtlMinutes, 5, 120));
        _cache.Set(
            $"{ConvPrefix}{session.ConversationId}",
            session,
            new MemoryCacheEntryOptions
            {
                SlidingExpiration = ttl,
                AbsoluteExpirationRelativeToNow = ttl * 2
            });
    }

    public bool Delete(string conversationId, int? ownerUserId, string? ownerGuestKey)
    {
        if (string.IsNullOrWhiteSpace(conversationId))
            return false;

        var key = $"{ConvPrefix}{conversationId.Trim()}";
        if (!_cache.TryGetValue<ConversationSession>(key, out var existing) || existing is null)
            return false;

        EnsureOwnership(existing, ownerUserId, ownerGuestKey);
        _cache.Remove(key);
        return true;
    }

    public AssistantAppointmentItem? GetIdempotentBooking(int patientId, string idempotencyKey)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
            return null;

        return _cache.TryGetValue<AssistantAppointmentItem>($"{IdemPrefix}{patientId}:{idempotencyKey.Trim()}", out var item)
            ? item
            : null;
    }

    public void RecordIdempotentBooking(int patientId, string idempotencyKey, AssistantAppointmentItem appointment)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
            return;

        _cache.Set(
            $"{IdemPrefix}{patientId}:{idempotencyKey.Trim()}",
            appointment,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(15)
            });
    }

    private static void EnsureOwnership(ConversationSession session, int? ownerUserId, string? ownerGuestKey)
    {
        if (session.OwnerUserId.HasValue)
        {
            if (!ownerUserId.HasValue || session.OwnerUserId.Value != ownerUserId.Value)
                throw new ForbiddenException("You are not authorized to access another user's assistant conversation.");
            return;
        }

        // Anonymous session: if caller is another guest key, reject cross-session access
        if (!string.IsNullOrWhiteSpace(session.OwnerGuestKey) &&
            !ownerUserId.HasValue &&
            !string.Equals(session.OwnerGuestKey, ownerGuestKey, StringComparison.Ordinal))
        {
            throw new ForbiddenException("You are not authorized to access this conversation session.");
        }

        // Upgrade guest session ownership cleanly when the same browser user signs in
        if (ownerUserId.HasValue && !session.OwnerUserId.HasValue)
        {
            session.OwnerUserId = ownerUserId.Value;
            session.OwnerGuestKey = null;
        }
    }
}
