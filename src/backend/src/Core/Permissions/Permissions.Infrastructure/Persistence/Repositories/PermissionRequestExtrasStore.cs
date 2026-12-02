using Microsoft.EntityFrameworkCore;
using Permissions.Application.Abstractions;

namespace Permissions.Infrastructure.Persistence;

// RF-VER-03: adjuntos (OwnsMany, se cargan con la solicitud) y términos de una página de solicitudes.
internal sealed class PermissionRequestExtrasStore(PermissionsDbContext db) : IPermissionRequestExtrasStore
{
    public async Task<IReadOnlyDictionary<Guid, PermissionRequestExtras>> GetAsync(
        IReadOnlyCollection<Guid> requestIds, CancellationToken cancellationToken)
    {
        // Un arreglo, no un set: Contains se traduce a SQL (AGENTS.md §8).
        var ids = requestIds.ToArray();
        var requests = await db.PermissionRequests
            .AsNoTracking()
            .Where(r => ids.Contains(r.Id))
            .ToListAsync(cancellationToken);

        return requests.ToDictionary(
            r => r.Id,
            r => new PermissionRequestExtras(
                r.Attachments
                    .OrderBy(a => a.Key, StringComparer.Ordinal)
                    .Select(a => new PermissionRequestExtras.Attachment(a.Key, a.DocumentId))
                    .ToList(),
                r.TermsVersion,
                r.TermsAcceptedAt));
    }
}
