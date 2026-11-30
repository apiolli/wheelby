using Audit.Contracts;
using Microsoft.EntityFrameworkCore;
using Permissions.Domain.PermissionGrants;
using Permissions.Domain.PermissionRequests;

namespace Permissions.Infrastructure.Persistence;

internal sealed class PermissionsDbContext(DbContextOptions<PermissionsDbContext> options)
    : DbContext(options)
{
    public const string Schema = "permissions";

    public DbSet<PermissionRequest> PermissionRequests => Set<PermissionRequest>();
    public DbSet<PermissionGrant> PermissionGrants => Set<PermissionGrant>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(PermissionsDbContext).Assembly);

        // RF-AUD-02: escribe en audit."AuditEntries" en el mismo SaveChanges; la tabla es de Audit.
        modelBuilder.MapAuditEntries(excludeFromMigrations: true);
    }
}
