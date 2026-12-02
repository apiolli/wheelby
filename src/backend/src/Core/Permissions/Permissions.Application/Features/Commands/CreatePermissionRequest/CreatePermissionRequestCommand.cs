using Shared.Application.Abstractions;

namespace Permissions.Application.Features.CreatePermissionRequest;

// RF-VER-01: un documento adjunto, con la clave que pide la definición del permiso.
public sealed record PermissionAttachmentInput(string Key, Guid DocumentId);

// Attachments y AcceptTerms son opcionales: un permiso sin requisitos se pide como antes.
public sealed record CreatePermissionRequestCommand(
    string PermissionCode,
    IReadOnlyList<PermissionAttachmentInput>? Attachments = null,
    bool AcceptTerms = false) : ICommand<Guid>;
