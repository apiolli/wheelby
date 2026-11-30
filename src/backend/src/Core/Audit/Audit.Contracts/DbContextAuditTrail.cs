using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Audit.Contracts;

// IAuditTrail reutilizable: agrega la fila al DbContext del módulo que cambia.
// Cada módulo la registra sobre su propio DbContext (scoped).
public sealed class DbContextAuditTrail<TContext>(TContext db) : IAuditTrail
    where TContext : DbContext
{
    // camelCase; las fechas salen en ISO 8601 con Z.
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public void Record(AuditRecord record)
    {
        ArgumentNullException.ThrowIfNull(record);
        ArgumentNullException.ThrowIfNull(record.Actor);

        var entry = AuditEntry.Create(
            record.OccurredAt,
            record.Actor.Id,
            record.Actor.Email,
            record.Actor.Role,
            record.Action,
            record.EntityType,
            record.EntityId,
            JsonSerializer.Serialize(record.OldValues, JsonOptions),
            JsonSerializer.Serialize(record.NewValues, JsonOptions));

        db.Set<AuditEntry>().Add(entry);
    }
}
