namespace DentalClinic.Domain.Common;

public abstract class BaseEntity
{
    public int Id { get; set; }
}

public abstract class AuditableEntity : BaseEntity
{
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
}

public abstract class ConcurrencyAuditableEntity : AuditableEntity
{
    public byte[] RowVersion { get; set; } = [];
}
