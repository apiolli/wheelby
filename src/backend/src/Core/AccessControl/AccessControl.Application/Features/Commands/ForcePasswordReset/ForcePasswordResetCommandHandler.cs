using AccessControl.Application.Abstractions;
using AccessControl.Application.Common;
using AccessControl.Contracts;
using AccessControl.Domain.Users;
using Audit.Contracts;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Notifications.Contracts;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace AccessControl.Application.Features.ForcePasswordReset;

internal sealed class ForcePasswordResetCommandHandler(
    IUserRepository users,
    ISessionRepository sessions,
    IOneTimeTokenGenerator tokenGenerator,
    IPasswordHasher passwordHasher,
    IEmailQueue emailQueue,
    IClock clock,
    ICurrentUser currentUser,
    [FromKeyedServices(UserAudit.TrailKey)] IAuditTrail auditTrail) : IRequestHandler<ForcePasswordResetCommand, Unit>
{
    public async Task<Unit> Handle(ForcePasswordResetCommand request, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(request.UserId, cancellationToken)
            ?? throw new NotFoundException("El usuario no existe.");

        var utcNow = clock.UtcNow;

        var unusableHash = passwordHasher.Hash(tokenGenerator.Generate().Value);
        var code = tokenGenerator.Generate();
        user.ForcePasswordReset(unusableHash, code.Hash, utcNow);

        await SessionRevocation.RevokeAllAsync(sessions, user.Id, utcNow, cancellationToken);

        // RF-AUD-05: registro del Administrador. Cuando el usuario use el código queda otro, el suyo.
        auditTrail.Record(UserAudit.PasswordResetForced(user, UserAudit.Actor(currentUser), utcNow));
        await users.SaveChangesAsync(cancellationToken);

        await emailQueue.EnqueueAsync(
            user.Email.Value,
            PasswordResetEmail.Subject,
            PasswordResetEmail.BuildBody(user.FullName, code.Value, User.PasswordResetTokenLifetime, forcedByAdministrator: true),
            cancellationToken);

        return Unit.Value;
    }
}
