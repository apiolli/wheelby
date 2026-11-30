using AccessControl.Application.Abstractions;
using AccessControl.Application.Common;
using AccessControl.Domain.Users;
using AccessControl.Domain.Users.Exceptions;
using Audit.Contracts;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Shared.Application.Abstractions;

namespace AccessControl.Application.Features.ResetPassword;

internal sealed class ResetPasswordCommandHandler(
    IUserRepository users,
    ISessionRepository sessions,
    IOneTimeTokenGenerator tokenGenerator,
    IPasswordHasher passwordHasher,
    IClock clock,
    [FromKeyedServices(UserAudit.TrailKey)] IAuditTrail auditTrail) : IRequestHandler<ResetPasswordCommand, Unit>
{
    public async Task<Unit> Handle(ResetPasswordCommand request, CancellationToken cancellationToken)
    {
        var email = Email.Create(request.Email);
        var user = await users.GetByEmailAsync(email, cancellationToken)
            ?? throw new InvalidPasswordResetTokenException();

        var utcNow = clock.UtcNow;

        user.ResetPassword(tokenGenerator.Hash(request.Code), passwordHasher.Hash(request.NewPassword), utcNow);
        await SessionRevocation.RevokeAllAsync(sessions, user.Id, utcNow, cancellationToken);

        // RF-AUD-05: anónimo, así que el actor es el propio usuario. Un código inválido sale antes.
        auditTrail.Record(UserAudit.PasswordReset(user, utcNow));
        await users.SaveChangesAsync(cancellationToken);

        return Unit.Value;
    }
}
