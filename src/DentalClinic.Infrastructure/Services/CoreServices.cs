using System.Text.Json;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Entities;

namespace DentalClinic.Infrastructure.Services;

public class SystemDateTimeProvider : IDateTimeProvider
{
    public DateTime UtcNow => DateTime.UtcNow;
}

public class AuditService : IAuditService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;

    public AuditService(IApplicationDbContext db, ICurrentUserService currentUser, IDateTimeProvider dateTime)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
    }

    public void Enqueue(
        string action,
        string entityName,
        string? entityId,
        object? oldValues = null,
        object? newValues = null,
        int? actorUserId = null)
    {
        var log = new AuditLog
        {
            UserId = actorUserId ?? _currentUser.UserId,
            Action = action,
            EntityName = entityName,
            EntityId = entityId,
            OldValuesJson = oldValues is null ? null : JsonSerializer.Serialize(oldValues),
            NewValuesJson = newValues is null ? null : JsonSerializer.Serialize(newValues),
            IpAddress = _currentUser.IpAddress,
            CorrelationId = _currentUser.CorrelationId,
            TimestampUtc = _dateTime.UtcNow
        };

        _db.AuditLogs.Add(log);
    }

    public async Task LogAsync(
        string action,
        string entityName,
        string? entityId,
        object? oldValues = null,
        object? newValues = null,
        int? actorUserId = null,
        CancellationToken ct = default)
    {
        Enqueue(action, entityName, entityId, oldValues, newValues, actorUserId);
        await _db.SaveChangesAsync(ct);
    }
}
