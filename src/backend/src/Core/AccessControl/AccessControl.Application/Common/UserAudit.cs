using AccessControl.Contracts;
using AccessControl.Domain.Users;
using Audit.Contracts;

namespace AccessControl.Application.Common;

// RF-AUD-04 y RF-AUD-05: arma los registros de auditoría de un usuario.
// Los valores describen el estado y nunca llevan hash, código, token ni contraseña.
public static class UserAudit
{
    // Clave del IAuditTrail de este módulo: escribe en AccessControlDbContext, el mismo
    // SaveChanges que el usuario. Sin clave, el último módulo registrado ganaría.
    public const string TrailKey = "access-control";

    public static AuditActor Actor(ICurrentUser user) => new(user.Id, user.Email, user.Role);

    public static string Status(User user)
        => user.IsDisabled ? "Disabled" : user.IsActive ? "Active" : "PendingActivation";

    public static AuditRecord RoleChanged(User user, Role previous, AuditActor actor, DateTime utcNow)
        => Record(AuditActions.UserRoleChanged, user, actor, utcNow,
            new { role = previous.ToString() },
            new { role = user.Role.ToString() });

    public static AuditRecord Disabled(User user, string previousStatus, AuditActor actor, DateTime utcNow)
        => Record(AuditActions.UserDisabled, user, actor, utcNow,
            new { status = previousStatus, disabledAt = (DateTime?)null },
            new { status = Status(user), disabledAt = user.DisabledAt });

    public static AuditRecord Enabled(
        User user, string previousStatus, DateTime? previousDisabledAt, AuditActor actor, DateTime utcNow)
        => Record(AuditActions.UserEnabled, user, actor, utcNow,
            new { status = previousStatus, disabledAt = previousDisabledAt },
            new { status = Status(user), disabledAt = user.DisabledAt });

    private static AuditRecord Record(
        string action, User user, AuditActor actor, DateTime utcNow, object before, object after)
        => new(action, AuditEntityTypes.User, user.Id.ToString(), actor, before, after, utcNow);
}
