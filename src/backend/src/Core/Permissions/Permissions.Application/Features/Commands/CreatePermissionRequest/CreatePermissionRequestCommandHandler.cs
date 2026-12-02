using AccessControl.Contracts;
using Documents.Contracts;
using FluentValidation;
using FluentValidation.Results;
using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Contracts;
using Permissions.Domain.PermissionRequests;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Permissions.Application.Features.CreatePermissionRequest;

internal sealed class CreatePermissionRequestCommandHandler(
    IPermissionRequestRepository requests,
    IPermissionGrantRepository grants,
    IPermissionCatalog catalog,
    IPermissionsUnitOfWork unitOfWork,
    ICurrentUser currentUser,
    IClock clock,
    // RF-NOT-01: opcional y al final para que las pruebas previas sigan compilando sin cambios.
    // En la API siempre está registrado.
    IPermissionRequestNotifier? notifier = null,
    // RF-VER-01: también opcional y al final, por el mismo motivo (decisión del estudiante en T4).
    // En la API siempre está registrado; solo hace falta si el permiso pide adjuntos.
    IDocumentAccess? documents = null) : IRequestHandler<CreatePermissionRequestCommand, Guid>
{
    internal const string AttachmentsField = "Attachments";
    internal const string AcceptTermsField = "AcceptTerms";

    public async Task<Guid> Handle(CreatePermissionRequestCommand request, CancellationToken cancellationToken)
    {
        // 1. El catálogo es la fuente de verdad: un código que no existe no se puede solicitar.
        if (!catalog.Exists(request.PermissionCode))
            throw new BadRequestException($"El permiso '{request.PermissionCode}' no existe en el catálogo.");

        var definition = catalog.Find(request.PermissionCode);

        // 2. RF-ANF-01: los permisos previos que pide la definición deben estar concedidos.
        foreach (var prerequisite in definition?.PrerequisiteCodes ?? [])
        {
            if (await grants.ExistsAsync(currentUser.Id, prerequisite, cancellationToken))
                continue;

            var name = catalog.Find(prerequisite)?.DisplayName ?? prerequisite;
            throw new ForbiddenException(
                $"Primero debes completar: {name}.", PermissionErrorCodes.PrerequisiteMissing);
        }

        // 3 y 4. Igual que antes.
        if (await requests.ExistsPendingAsync(currentUser.Id, request.PermissionCode, cancellationToken))
            throw new ConflictException("Ya tienes una solicitud pendiente de ese permiso.");

        if (await grants.ExistsAsync(currentUser.Id, request.PermissionCode, cancellationToken))
            throw new ConflictException("Ya tienes concedido ese permiso.");

        // 5 a 8. Adjuntos: exactamente los que pide la definición, del propio usuario y del tipo admitido.
        var attachments = await CheckAttachmentsAsync(definition, request.Attachments ?? [], cancellationToken);

        // 9. RF-ANF-01: si la definición tiene términos, hay que aceptarlos; se guarda la versión.
        var termsVersion = definition?.TermsVersion;
        if (termsVersion is not null && !request.AcceptTerms)
            throw Invalid(AcceptTermsField, "Debes aceptar los términos de anfitrión.");

        var permissionRequest = PermissionRequest.Create(
            currentUser.Id,
            request.PermissionCode,
            clock.UtcNow,
            attachments,
            termsVersion);

        await requests.AddAsync(permissionRequest, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        // Efecto secundario posterior al guardado: un fallo se registra y no cambia la respuesta.
        if (notifier is not null)
            await notifier.RequestCreatedAsync(permissionRequest, cancellationToken);

        return permissionRequest.Id;
    }

    private async Task<IReadOnlyDictionary<string, Guid>?> CheckAttachmentsAsync(
        IPermissionDefinition? definition,
        IReadOnlyList<PermissionAttachmentInput> sent,
        CancellationToken cancellationToken)
    {
        var required = definition?.RequiredAttachments ?? [];
        if (required.Count == 0 && sent.Count == 0)
            return null;

        var byKey = required.ToDictionary(r => r.Key, StringComparer.Ordinal);

        var repeated = sent.GroupBy(a => a.Key, StringComparer.Ordinal).FirstOrDefault(g => g.Count() > 1);
        if (repeated is not null)
            throw Invalid(AttachmentsField, $"Adjuntaste dos veces {LabelOf(byKey, repeated.Key)}.");

        var unknown = sent.FirstOrDefault(a => !byKey.ContainsKey(a.Key));
        if (unknown is not null)
            throw Invalid(AttachmentsField, $"Este permiso no pide el documento \"{unknown.Key}\".");

        var missing = required.FirstOrDefault(r => sent.All(a => a.Key != r.Key));
        if (missing is not null)
            throw Invalid(AttachmentsField, $"Falta adjuntar: {missing.Label}.");

        if (sent.Select(a => a.DocumentId).Distinct().Count() != sent.Count)
            throw Invalid(AttachmentsField, "Un mismo documento no puede ir en dos requisitos.");

        if (documents is null)
            throw new InvalidOperationException("IDocumentAccess no está registrado y el permiso pide adjuntos.");

        foreach (var attachment in sent)
        {
            var requirement = byKey[attachment.Key];
            var info = await documents.GetInfoAsync(attachment.DocumentId, cancellationToken)
                ?? throw Invalid(AttachmentsField, $"El documento de {requirement.Label} no existe.");

            if (info.OwnerId != currentUser.Id)
                throw new ForbiddenException(
                    "Solo puedes adjuntar tus propios documentos.", PermissionErrorCodes.AttachmentNotOwner);

            if (!requirement.AllowedContentTypes.Contains(info.ContentType, StringComparer.OrdinalIgnoreCase))
                throw Invalid(AttachmentsField, $"{requirement.Label} debe ser PDF, JPG o PNG.");
        }

        return sent.ToDictionary(a => a.Key, a => a.DocumentId, StringComparer.Ordinal);
    }

    private static string LabelOf(Dictionary<string, PermissionAttachmentRequirement> byKey, string key)
        => byKey.TryGetValue(key, out var requirement) ? requirement.Label : $"\"{key}\"";

    // 400 con el campo en errors, por el mismo camino que los validadores (GlobalExceptionHandler).
    internal static ValidationException Invalid(string field, string message)
        => new([new ValidationFailure(field, message)]);
}
