using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Permissions.Domain.PermissionRequests;

namespace Permissions.Infrastructure.Persistence;

internal sealed class PermissionRequestConfiguration : IEntityTypeConfiguration<PermissionRequest>
{
    public void Configure(EntityTypeBuilder<PermissionRequest> builder)
    {
        builder.ToTable("PermissionRequests");

        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).ValueGeneratedNever();

        // Guids sin clave foránea hacia otros esquemas (RD-03):
        // la integridad entre módulos se garantizará en los casos de uso.
        builder.Property(r => r.RequesterId).IsRequired();
        builder.Property(r => r.ApproverId);

        builder.Property(r => r.PermissionCode)
            .HasMaxLength(PermissionCodeRules.MaxLength)
            .IsRequired();

        builder.Property(r => r.Status)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(r => r.CreatedAt).IsRequired();
        builder.Property(r => r.ResolvedAt);
        builder.Property(r => r.RejectionReason);

        // RF-VER-01: adjuntos (clave → documento). Tabla propia, sin clave foránea hacia Documents (RD-03).
        builder.OwnsMany(r => r.Attachments, a =>
        {
            a.ToTable("PermissionRequestAttachments");
            a.WithOwner().HasForeignKey("PermissionRequestId");
            a.HasKey("PermissionRequestId", nameof(PermissionRequestAttachment.Key));
            a.Property(x => x.Key).HasMaxLength(PermissionRequestAttachment.KeyMaxLength);
            a.Property(x => x.DocumentId).IsRequired();
        });
        builder.Navigation(r => r.Attachments).UsePropertyAccessMode(PropertyAccessMode.Field);

        // RF-ANF-01: versión y fecha de los términos aceptados al solicitar.
        builder.Property(r => r.TermsVersion).HasMaxLength(PermissionRequest.TermsVersionMaxLength);
        builder.Property(r => r.TermsAcceptedAt);

        // Solo puede existir una solicitud pendiente por usuario y código.
        builder.HasIndex(r => new { r.RequesterId, r.PermissionCode })
            .IsUnique()
            .HasFilter("\"Status\" = 'Pending'");

        // Token de concurrencia: la columna de sistema xmin de PostgreSQL.
        builder.Property<uint>("xmin").IsRowVersion();

        builder.Ignore(r => r.DomainEvents);
    }
}
