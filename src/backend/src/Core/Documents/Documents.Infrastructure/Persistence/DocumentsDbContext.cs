using Audit.Contracts;
using Documents.Domain.Documents;
using Microsoft.EntityFrameworkCore;

namespace Documents.Infrastructure.Persistence;

internal sealed class DocumentsDbContext(DbContextOptions<DocumentsDbContext> options)
    : DbContext(options)
{
    public const string Schema = "documents";

    public DbSet<Document> Documents => Set<Document>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(DocumentsDbContext).Assembly);

        // RF-AUD-03: escribe en audit."AuditEntries" en el mismo SaveChanges; la tabla es de Audit.
        modelBuilder.MapAuditEntries(excludeFromMigrations: true);
    }
}
