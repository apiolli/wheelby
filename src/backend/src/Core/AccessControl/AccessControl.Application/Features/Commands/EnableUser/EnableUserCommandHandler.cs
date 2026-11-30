using AccessControl.Application.Abstractions;
using AccessControl.Application.Common;
using AccessControl.Contracts;
using Audit.Contracts;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace AccessControl.Application.Features.EnableUser;

internal sealed class EnableUserCommandHandler(
    IUserRepository users,
    ICurrentUser currentUser,
    IClock clock,
    [FromKeyedServices(UserAudit.TrailKey)] IAuditTrail auditTrail)
    : IRequestHandler<EnableUserCommand, Unit>
{
    public async Task<Unit> Handle(EnableUserCommand request, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(request.UserId, cancellationToken)
            ?? throw new NotFoundException("El usuario no existe.");

        var previousStatus = UserAudit.Status(user);
        var previousDisabledAt = user.DisabledAt;

        // Reactivar no salta la confirmación del correo: si nunca activó, sigue sin poder entrar.
        user.Enable();

        // RF-AUD-04: reactivar a alguien que no estaba desactivado no deja registro.
        if (previousDisabledAt is not null)
            auditTrail.Record(UserAudit.Enabled(
                user, previousStatus, previousDisabledAt, UserAudit.Actor(currentUser), clock.UtcNow));

        await users.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
