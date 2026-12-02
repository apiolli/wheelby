namespace Permissions.Contracts;

// Códigos estables de problem+json (extensions.code) de las solicitudes con requisitos.
public static class PermissionErrorCodes
{
    public const string PrerequisiteMissing = "permission.prerequisite-missing";
    public const string AttachmentNotOwner = "permission.attachment-not-owner";
    public const string AttachmentMissing = "permission.attachment-missing";
}
