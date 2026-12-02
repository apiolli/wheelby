namespace Permissions.Application.DTOs;

// RF-VER-03: una solicitud tal como la ven el solicitante y el Administrador: el resumen de
// siempre más el nombre visible del permiso, sus adjuntos y los términos aceptados.
public sealed record PermissionRequestDTO(
    Guid Id,
    Guid RequesterId,
    string PermissionCode,
    string DisplayName,
    string Status,
    Guid? ApproverId,
    DateTime CreatedAt,
    DateTime? ResolvedAt,
    string? RejectionReason,
    IReadOnlyList<PermissionRequestAttachmentDTO> Attachments,
    string? TermsVersion,
    DateTime? TermsAcceptedAt);

// Missing: el documento ya no existe (el usuario lo eliminó); FileName y ContentType van en null.
public sealed record PermissionRequestAttachmentDTO(
    string Key,
    string Label,
    Guid DocumentId,
    string? FileName,
    string? ContentType,
    bool Missing);

// RF-VER-04: una definición del catálogo, con sus requisitos.
public sealed record PermissionDefinitionDTO(
    string Code,
    string DisplayName,
    string Description,
    IReadOnlyList<string> PrerequisiteCodes,
    IReadOnlyList<PermissionAttachmentRequirementDTO> RequiredAttachments,
    string? TermsVersion);

public sealed record PermissionAttachmentRequirementDTO(
    string Key, string Label, IReadOnlyList<string> AllowedContentTypes);

// RF-VER-04: los permisos concedidos del usuario de la sesión.
public sealed record MyPermissionsDTO(IReadOnlyList<string> Codes);
