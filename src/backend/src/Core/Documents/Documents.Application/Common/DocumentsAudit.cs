using AccessControl.Contracts;
using Audit.Contracts;
using Documents.Domain.Documents;

namespace Documents.Application.Common;

// RF-AUD-03: arma los registros de auditoría de un documento.
public static class DocumentsAudit
{
    // Clave del IAuditTrail de este módulo: escribe en DocumentsDbContext, el mismo
    // SaveChanges que el documento. Sin clave, el último módulo registrado ganaría.
    public const string TrailKey = "documents";

    private static AuditActor Actor(ICurrentUser user) => new(user.Id, user.Email, user.Role);

    public static AuditRecord Uploaded(Document document, ICurrentUser user)
        => new(
            AuditActions.DocumentUploaded,
            AuditEntityTypes.Document,
            document.Id.ToString(),
            Actor(user),
            new { state = "absent" },
            new
            {
                state = "active",
                ownerId = document.OwnerId,
                fileName = document.FileName,
                contentType = document.ContentType,
                sizeBytes = document.SizeBytes,
                uploadedAt = document.UploadedAt,
            },
            document.UploadedAt);

    public static AuditRecord Deleted(Document document, ICurrentUser user)
        => new(
            AuditActions.DocumentDeleted,
            AuditEntityTypes.Document,
            document.Id.ToString(),
            Actor(user),
            new
            {
                state = "active",
                ownerId = document.OwnerId,
                fileName = document.FileName,
                contentType = document.ContentType,
                sizeBytes = document.SizeBytes,
            },
            new
            {
                state = "deleted",
                ownerId = document.OwnerId,
                fileName = document.FileName,
                contentType = document.ContentType,
                sizeBytes = document.SizeBytes,
                deletedAt = document.DeletedAt,
                deletedBy = document.DeletedBy,
            },
            document.DeletedAt!.Value);
}
