using AccessControl.Application.Abstractions;
using AccessControl.Application.Common;
using AccessControl.Contracts;
using Audit.Contracts;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace AccessControl.Application.Features.DisableUser;

internal sealed class DisableUserCommandHandler(
    IUserRepository users,
    ISessionRepository sessions,
    ICurrentUser currentUser,
    IClock clock,
    [FromKeyedServices(UserAudit.TrailKey)] IAuditTrail auditTrail) : IRequestHandler<DisableUserCommand, Unit>
{
    public async Task<Unit> Handle(DisableUserCommand request, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(request.UserId, cancellationToken)
            ?? throw new NotFoundException("El usuario no existe.");

        var utcNow = clock.UtcNow;
        var wasDisabled = user.IsDisabled;
        var previousStatus = UserAudit.Status(user);

        // El dominio impide que un administrador se desactive a sí mismo
        user.Disable(currentUser.Id, utcNow);

        // Se revocan todas sus sesiones
        await SessionRevocation.RevokeAllAsync(sessions, user.Id, utcNow, cancellationToken);

        // RF-AUD-04: desactivar a alguien ya desactivado no deja registro.
        if (!wasDisabled)
            auditTrail.Record(UserAudit.Disabled(user, previousStatus, UserAudit.Actor(currentUser), utcNow));

        await users.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
