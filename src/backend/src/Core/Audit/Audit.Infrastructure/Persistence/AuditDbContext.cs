using Audit.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Audit.Infrastructure.Persistence;

// Dueño del esquema audit: su migración crea la tabla, los índices y el trigger.
// Los demás módulos mapean la misma entidad con ExcludeFromMigrations y solo escriben.
internal sealed class AuditDbContext(DbContextOptions<AuditDbContext> options) : DbContext(options)
{
    public const string Schema = AuditModel.Schema;

    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.MapAuditEntries(excludeFromMigrations: false);
    }
}
