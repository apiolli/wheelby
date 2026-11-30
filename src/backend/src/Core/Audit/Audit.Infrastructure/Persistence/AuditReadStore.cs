using System.Text.Json;
using Audit.Application.Abstractions;
using Audit.Application.Common;
using Audit.Application.DTOs;
using Audit.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Audit.Infrastructure.Persistence;

// RF-AUD-07: solo lectura (AsNoTracking). Orden OccurredAt DESC, Id, que cubre el índice.
internal sealed class AuditReadStore(AuditDbContext db) : IAuditReadStore
{
    public async Task<PagedResult<AuditEntryDTO>> ListAsync(
        AuditFilter filter, int page, int pageSize, CancellationToken cancellationToken)
    {
        var query = db.AuditEntries.AsNoTracking();

        if (filter.ActorId is { } actorId)
            query = query.Where(e => e.ActorId == actorId);
        if (filter.EntityType is { } entityType)
            query = query.Where(e => e.EntityType == entityType);
        if (filter.EntityId is { } entityId)
            query = query.Where(e => e.EntityId == entityId);
        if (filter.Action is { } action)
            query = query.Where(e => e.Action == action);
        if (filter.FromUtc is { } fromUtc)
            query = query.Where(e => e.OccurredAt >= fromUtc);
        if (filter.ToUtcExclusive is { } toUtcExclusive)
            query = query.Where(e => e.OccurredAt < toUtcExclusive);

        var total = await query.CountAsync(cancellationToken);

        var rows = await query
            .OrderByDescending(e => e.OccurredAt).ThenBy(e => e.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResult<AuditEntryDTO>(rows.Select(ToDto).ToList(), page, pageSize, total);
    }

    public async Task<AuditEntryDTO?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var row = await db.AuditEntries.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, cancellationToken);
        return row is null ? null : ToDto(row);
    }

    private static AuditEntryDTO ToDto(AuditEntry e) => new(
        e.Id,
        DateTime.SpecifyKind(e.OccurredAt, DateTimeKind.Utc),
        e.ActorId,
        e.ActorEmail,
        e.ActorRole,
        e.Action,
        e.EntityType,
        e.EntityId,
        Parse(e.OldValues),
        Parse(e.NewValues));

    private static JsonElement Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }
}
