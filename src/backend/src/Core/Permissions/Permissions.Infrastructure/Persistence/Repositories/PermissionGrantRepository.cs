using Microsoft.EntityFrameworkCore;
using Permissions.Application.Abstractions;
using Permissions.Domain.PermissionGrants;

namespace Permissions.Infrastructure.Persistence;

internal sealed class PermissionGrantRepository(PermissionsDbContext db)
    : IPermissionGrantRepository, IPermissionGrantReadStore
{
    // RF-VER-04: los códigos concedidos al usuario, ordenados.
    public async Task<IReadOnlyList<string>> ListCodesAsync(Guid userId, CancellationToken cancellationToken)
        => await db.PermissionGrants
            .AsNoTracking()
            .Where(g => g.UserId == userId)
            .Select(g => g.PermissionCode)
            .Distinct()
            .OrderBy(c => c)
            .ToListAsync(cancellationToken);

    public Task<bool> ExistsAsync(
        Guid userId,
        string permissionCode,
        CancellationToken cancellationToken)
        => db.PermissionGrants.AnyAsync(
            g => g.UserId == userId && g.PermissionCode == permissionCode,
            cancellationToken);

    public async Task AddAsync(PermissionGrant grant, CancellationToken cancellationToken)
        => await db.PermissionGrants.AddAsync(grant, cancellationToken);
}
