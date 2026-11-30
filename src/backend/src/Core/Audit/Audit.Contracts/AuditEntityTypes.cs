namespace Audit.Contracts;

// Texto libre para Audit (RD-03): no conoce las entidades de otros módulos.
public static class AuditEntityTypes
{
    public const string User = "User";
    public const string PermissionRequest = "PermissionRequest";
    public const string Document = "Document";

    public static IReadOnlyList<string> All { get; } = [User, PermissionRequest, Document];
}
