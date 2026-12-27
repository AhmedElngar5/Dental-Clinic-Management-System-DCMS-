using System.Collections.Concurrent;
using DentalClinic.Domain.Exceptions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace DentalClinic.Application.Features.SmartAssistant;

/// <summary>
/// Server-side ownership- and role-enforced conversation store backed by IMemoryCache.
/// Isolates authenticated users, guest sessions, and role modes; serializes concurrent turns
/// per conversationId; expires abandoned booking drafts; and tracks booking idempotency keys.
/// </summary>
public sealed class InMemoryChatConversationStore : IChatConversationStore
{
    private const string ConvPrefix = "dcms_chat_conv:";
    private const string IdemPrefix = "dcms_chat_idem:";

    private readonly IMemoryCache _cache;
    private readonly GeminiOptions _options;
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _sessionLocks = new(StringComparer.Ordinal);

    public InMemoryChatConversationStore(IMemoryCache cache, IOptions<GeminiOptions> options)
    {
        _cache = cache;
        _options = options.Value;
    }

    public async Task<IDisposable> AcquireSessionLockAsync(string? conversationId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(conversationId))
            return NoOpReleaser.Instance;

        var key = conversationId.Trim();
        var sem = _sessionLocks.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));
        await sem.WaitAsync(ct);
        return new SemaphoreReleaser(sem);
    }

    private sealed class NoOpReleaser : IDisposable
    {
        public static readonly NoOpReleaser Instance = new();
        public void Dispose() { }
    }

    private sealed class SemaphoreReleaser(SemaphoreSlim semaphore) : IDisposable
    {
        private int _disposed;
        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 0)
                semaphore.Release();
        }
    }

    public ConversationSession GetOrCreate(
        string? conversationId,
        int? ownerUserId,
        string? ownerGuestKey,
        AssistantRoleMode roleMode,
        string defaultLanguage,
        DateTime utcNow)
    {
        if (!string.IsNullOrWhiteSpace(conversationId))
        {
            var trimmed = conversationId.Trim();
            if (_cache.TryGetValue<ConversationSession>($"{ConvPrefix}{trimmed}", out var existing) && existing is not null)
            {
                EnsureOwnershipAndRole(existing, ownerUserId, ownerGuestKey, roleMode);

                // Clean up expired slot offers & abandoned booking drafts automatically
                existing.OfferedSlots.RemoveAll(s => s.ExpiresAtUtc <= utcNow);
                if (existing.PendingBooking is not null && existing.PendingBooking.ExpiresAtUtc <= utcNow)
                {
                    existing.PendingBooking = null;
                    if (existing.Stage == "AwaitingConfirmation")
                        existing.Stage = "Idle";
                }

                // Never permit stale booking drafts outside Patient mode
                if (roleMode != AssistantRoleMode.Patient && existing.PendingBooking is not null)
                {
                    existing.PendingBooking = null;
                    existing.OfferedSlots.Clear();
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
            RoleMode = roleMode,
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
                AbsoluteExpirationRelativeToNow = ttl * 2,
                Size = 1
            });
    }

    public bool Delete(string conversationId, int? ownerUserId, string? ownerGuestKey)
    {
        if (string.IsNullOrWhiteSpace(conversationId))
            return false;

        var key = $"{ConvPrefix}{conversationId.Trim()}";
        if (!_cache.TryGetValue<ConversationSession>(key, out var existing) || existing is null)
            return false;

        EnsureOwnershipOnly(existing, ownerUserId, ownerGuestKey);
        _cache.Remove(key);
        _sessionLocks.TryRemove(conversationId.Trim(), out _);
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
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(15),
                Size = 1
            });
    }

    private static void EnsureOwnershipOnly(ConversationSession session, int? ownerUserId, string? ownerGuestKey)
    {
        if (session.OwnerUserId.HasValue)
        {
            if (!ownerUserId.HasValue || session.OwnerUserId.Value != ownerUserId.Value)
                throw new ForbiddenException("You are not authorized to access another user's assistant conversation.");
            return;
        }

        if (string.IsNullOrWhiteSpace(session.OwnerGuestKey) ||
            string.IsNullOrWhiteSpace(ownerGuestKey) ||
            !string.Equals(session.OwnerGuestKey, ownerGuestKey, StringComparison.Ordinal))
        {
            throw new ForbiddenException("You are not authorized to access this conversation session.");
        }
    }

    private static void EnsureOwnershipAndRole(
        ConversationSession session,
        int? ownerUserId,
        string? ownerGuestKey,
        AssistantRoleMode currentRoleMode)
    {
        EnsureOwnershipOnly(session, ownerUserId, ownerGuestKey);

        // Authenticated session MUST stay pinned to its original role mode (prevents Patient <-> Doctor state reuse!)
        if (session.OwnerUserId.HasValue)
        {
            if (session.RoleMode != currentRoleMode)
            {
                throw new ForbiddenException("This conversation belongs to a different user role context.");
            }
            return;
        }

        // Anonymous session upgrading after sign-in: bind safely to authenticated user & role, wiping stale booking/guest context
        if (ownerUserId.HasValue && !session.OwnerUserId.HasValue)
        {
            session.OwnerUserId = ownerUserId.Value;
            session.OwnerGuestKey = null;
            session.RoleMode = currentRoleMode;
            session.PendingBooking = null;
            session.OfferedSlots.Clear();
            session.LastDoctorAppointmentIds.Clear();
            session.GeminiPreviousInteractionId = null;

            if (currentRoleMode != AssistantRoleMode.Patient)
            {
                session.LastDentistResults.Clear();
                session.SelectedDentistId = null;
                session.SelectedDentistName = null;
                session.SelectedDentistSpecialty = null;
                session.RequestedDate = null;
                session.History.Clear();
                session.Stage = "Idle";
            }
        }
    }
}
