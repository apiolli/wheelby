using Microsoft.EntityFrameworkCore;

namespace Audit.Contracts;

// Mapeo común de audit."AuditEntries". Audit lo usa con su migración; los demás
// DbContext lo usan con excludeFromMigrations: true, para escribir sin ser dueños del esquema.
public static class AuditModel
{
    public const string Schema = "audit";
    public const string Table = "AuditEntries";

    public static ModelBuilder MapAuditEntries(this ModelBuilder modelBuilder, bool excludeFromMigrations)
    {
        modelBuilder.Entity<AuditEntry>(builder =>
        {
            builder.ToTable(Table, Schema, table =>
            {
                if (excludeFromMigrations)
                    table.ExcludeFromMigrations();
            });

            builder.HasKey(e => e.Id);
            builder.Property(e => e.Id).ValueGeneratedNever();
            builder.Property(e => e.OccurredAt).IsRequired();
            builder.Property(e => e.ActorId).IsRequired();
            builder.Property(e => e.ActorEmail).HasMaxLength(AuditEntry.ActorEmailMaxLength).IsRequired();
            builder.Property(e => e.ActorRole).HasMaxLength(AuditEntry.ActorRoleMaxLength).IsRequired();
            builder.Property(e => e.Action).HasMaxLength(AuditEntry.ActionMaxLength).IsRequired();
            builder.Property(e => e.EntityType).HasMaxLength(AuditEntry.EntityTypeMaxLength).IsRequired();
            builder.Property(e => e.EntityId).HasMaxLength(AuditEntry.EntityIdMaxLength).IsRequired();
            builder.Property(e => e.OldValues).HasColumnType("jsonb").IsRequired();
            builder.Property(e => e.NewValues).HasColumnType("jsonb").IsRequired();

            // Listado por fecha, filtro por actor y filtro por entidad (RF-AUD-07).
            builder.HasIndex(e => new { e.OccurredAt, e.Id }).IsDescending(true, false);
            builder.HasIndex(e => new { e.ActorId, e.OccurredAt });
            builder.HasIndex(e => new { e.EntityType, e.EntityId, e.OccurredAt });
        });

        return modelBuilder;
    }
}
