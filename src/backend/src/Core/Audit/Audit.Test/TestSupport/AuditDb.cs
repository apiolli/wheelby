using Audit.Application.Features.ListAuditEntries;
using Audit.Contracts;
using Audit.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Audit.Test.TestSupport;

// RD-12: AuditDbContext sobre EF InMemory, con un nombre de base único por prueba.
// El SQL real de los filtros contra PostgreSQL se verifica a mano (README, sección Auditoría).
internal sealed class AuditDb
{
    public static readonly Guid Ana = Guid.Parse("11111111-1111-1111-1111-111111111111");
    public static readonly Guid Admin = Guid.Parse("22222222-2222-2222-2222-222222222222");

    public AuditDbContext Context { get; } = new(
        new DbContextOptionsBuilder<AuditDbContext>()
            .UseInMemoryDatabase($"audit-{Guid.NewGuid():N}")
            .Options);

    public ListAuditEntriesQueryHandler Handler => new(new AuditReadStore(Context));

    public async Task<AuditEntry> AddAsync(
        DateTime occurredAt,
        Guid? actorId = null,
        string entityType = "User",
        string entityId = "33333333-3333-3333-3333-333333333333",
        string action = "user.role-changed")
    {
        var entry = AuditEntry.Create(
            occurredAt, actorId ?? Admin, "admin@wheelby.dev", "Administrator", action,
            entityType, entityId, "{\"role\":\"Standard\"}", "{\"role\":\"Administrator\"}");
        Context.Add(entry);
        await Context.SaveChangesAsync();
        return entry;
    }

    public static DateTime Utc(int day, int hour = 12, int minute = 0)
        => new(2026, 12, day, hour, minute, 0, DateTimeKind.Utc);
}
