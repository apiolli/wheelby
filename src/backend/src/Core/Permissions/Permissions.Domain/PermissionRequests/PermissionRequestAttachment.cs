namespace Permissions.Domain.PermissionRequests;

// RF-VER-01: un documento adjunto a una solicitud, con la clave que pide la definición del
// permiso. Owned de PermissionRequest; tabla permissions."PermissionRequestAttachments".
// DocumentId apunta a Documents sin clave foránea entre esquemas (RD-03).
public sealed class PermissionRequestAttachment
{
    public const int KeyMaxLength = 50;

    public string Key { get; private set; } = default!;
    public Guid DocumentId { get; private set; }

    private PermissionRequestAttachment() { }

    internal PermissionRequestAttachment(string key, Guid documentId)
    {
        Key = key;
        DocumentId = documentId;
    }
}
