using AccessControl.Application.Abstractions;
using AccessControl.Application.Common;
using AccessControl.Contracts;
using Audit.Contracts;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace AccessControl.Application.Features.ChangeRole;

internal sealed class ChangeUserRoleCommandHandler(
    IUserRepository users,
    ICurrentUser currentUser,
    IClock clock,
    [FromKeyedServices(UserAudit.TrailKey)] IAuditTrail auditTrail)
    : IRequestHandler<ChangeUserRoleCommand, Unit>
{
    public async Task<Unit> Handle(ChangeUserRoleCommand request, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(request.UserId, cancellationToken)
            ?? throw new NotFoundException("El usuario no existe.");

        RoleParser.TryParse(request.Role, out var role);
        var previous = user.Role;
        user.ChangeRole(role);

        // RF-AUD-04: solo si hubo cambio real; cambiar al mismo rol no deja registro.
        if (user.Role != previous)
            auditTrail.Record(UserAudit.RoleChanged(user, previous, UserAudit.Actor(currentUser), clock.UtcNow));

        await users.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
