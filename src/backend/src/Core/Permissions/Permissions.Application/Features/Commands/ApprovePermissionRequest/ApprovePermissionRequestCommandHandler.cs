using AccessControl.Contracts;
using Audit.Contracts;
using Documents.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Permissions.Application.Common;
using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Contracts;
using Permissions.Domain.PermissionGrants;
using Permissions.Domain.PermissionRequests.Exceptions;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Permissions.Application.Features.ApprovePermissionRequest;

internal sealed class ApprovePermissionRequestCommandHandler(
    IPermissionRequestRepository requests,
    IPermissionGrantRepository grants,
    IPermissionsUnitOfWork unitOfWork,
    ICurrentUser currentUser,
    IClock clock,
    [FromKeyedServices(PermissionsAudit.TrailKey)] IAuditTrail auditTrail,
    // RF-NOT-02: opcional y al final para que las pruebas previas sigan compilando sin cambios.
    IPermissionRequestNotifier? notifier = null,
    // RF-VER-02: también opcional y al final, por el mismo motivo (decisión del estudiante en T4).
    // En la API siempre está registrado; solo hace falta si la solicitud tiene adjuntos.
    IDocumentAccess? documents = null) : IRequestHandler<ApprovePermissionRequestCommand, Unit>
{
    public async Task<Unit> Handle(
        ApprovePermissionRequestCommand request,
        CancellationToken cancellationToken)
    {
        // Orden de comprobaciones: 404, 403 (propia) y 409 (estado).
        var permissionRequest = await requests.GetByIdAsync(request.RequestId, cancellationToken)
            ?? throw new NotFoundException("La solicitud no existe.");

        if (permissionRequest.RequesterId == currentUser.Id)
            throw new CannotResolveOwnPermissionRequestException(
                "No puedes resolver tu propia solicitud de permiso.");

        // RF-VER-02: un adjunto que el usuario eliminó deja la solicitud sin respaldo. No se aprueba:
        // 409, sin cambiar el estado, sin concesión, sin aviso y sin registro de auditoría.
        await EnsureAttachmentsExistAsync(permissionRequest, cancellationToken);

        var utcNow = clock.UtcNow;
        var before = PermissionsAudit.Before(permissionRequest);

        // Aprobar y aplicar, y crear la concesión, todo en la misma operación.
        permissionRequest.Approve(currentUser.Id, utcNow);
        permissionRequest.MarkApplied(utcNow);

        var grant = PermissionGrant.Create(
            permissionRequest.RequesterId,
            permissionRequest.PermissionCode,
            permissionRequest.Id,
            utcNow);

        await grants.AddAsync(grant, cancellationToken);

        // RF-AUD-02: el registro entra en el mismo SaveChanges; si falla uno, no se guarda ninguno.
        auditTrail.Record(PermissionsAudit.Approved(permissionRequest, before, currentUser, utcNow));
        await unitOfWork.SaveChangesAsync(cancellationToken);

        // Solo si se guardó: un 403, 404 o 409 sale antes y no notifica (CA-NOT-02.3).
        if (notifier is not null)
            await notifier.RequestApprovedAsync(permissionRequest, cancellationToken);

        return Unit.Value;
    }

    private async Task EnsureAttachmentsExistAsync(
        Domain.PermissionRequests.PermissionRequest permissionRequest, CancellationToken cancellationToken)
    {
        if (permissionRequest.Attachments.Count == 0)
            return;

        if (documents is null)
            throw new InvalidOperationException("IDocumentAccess no está registrado y la solicitud tiene adjuntos.");

        foreach (var attachment in permissionRequest.Attachments)
        {
            if (await documents.GetInfoAsync(attachment.DocumentId, cancellationToken) is null)
                throw new ConflictException(
                    "Un documento adjunto fue eliminado. Rechaza la solicitud.",
                    PermissionErrorCodes.AttachmentMissing);
        }
    }
}
