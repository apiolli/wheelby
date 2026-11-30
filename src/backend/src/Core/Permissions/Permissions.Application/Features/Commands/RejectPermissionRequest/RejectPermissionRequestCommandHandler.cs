using AccessControl.Contracts;
using Audit.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Permissions.Application.Common;
using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Domain.PermissionRequests.Exceptions;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Permissions.Application.Features.RejectPermissionRequest;

internal sealed class RejectPermissionRequestCommandHandler(
    IPermissionRequestRepository requests,
    IPermissionsUnitOfWork unitOfWork,
    ICurrentUser currentUser,
    IClock clock,
    [FromKeyedServices(PermissionsAudit.TrailKey)] IAuditTrail auditTrail,
    // RF-NOT-02: opcional y al final para que las pruebas previas sigan compilando sin cambios.
    IPermissionRequestNotifier? notifier = null) : IRequestHandler<RejectPermissionRequestCommand, Unit>
{
    public async Task<Unit> Handle(
        RejectPermissionRequestCommand request,
        CancellationToken cancellationToken)
    {
        // Orden de comprobaciones: 404, 403 (propia) y 409 (estado).
        var permissionRequest = await requests.GetByIdAsync(request.RequestId, cancellationToken)
            ?? throw new NotFoundException("La solicitud no existe.");

        if (permissionRequest.RequesterId == currentUser.Id)
            throw new CannotResolveOwnPermissionRequestException(
                "No puedes resolver tu propia solicitud de permiso.");

        // El motivo obligatorio lo exige el dominio (400) y no el validador,
        // para no saltarse el orden de comprobaciones.
        var utcNow = clock.UtcNow;
        var before = PermissionsAudit.Before(permissionRequest);
        permissionRequest.Reject(currentUser.Id, utcNow, request.Reason);

        // RF-AUD-02: el registro entra en el mismo SaveChanges; si falla uno, no se guarda ninguno.
        auditTrail.Record(PermissionsAudit.Rejected(permissionRequest, before, currentUser, utcNow));
        await unitOfWork.SaveChangesAsync(cancellationToken);

        // Solo si se guardó: un 400, 403, 404 o 409 sale antes y no notifica (CA-NOT-02.3).
        if (notifier is not null)
            await notifier.RequestRejectedAsync(permissionRequest, cancellationToken);

        return Unit.Value;
    }
}
