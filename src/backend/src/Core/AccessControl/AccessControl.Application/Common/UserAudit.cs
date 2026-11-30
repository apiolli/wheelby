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

    // El propio usuario, cuando actúa sin sesión (restablecer con código).
    public static AuditActor Self(User user) => new(user.Id, user.Email.Value, user.Role.ToString());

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

    // RF-AUD-05: el usuario completa el restablecimiento con su código. Este handler no sabe
    // quién inició el flujo ni si la contraseña anterior servía (tras un forzado, no servía),
    // así que no lo afirma: solo que había un código pendiente y que lo completó el usuario.
    // Quién lo inició queda en su propio registro: forgot-password no se audita, y el forzado
    // deja user.password-reset-forced con initiatedBy = "administrator".
    public static AuditRecord PasswordReset(User user, DateTime utcNow)
        => Record(AuditActions.UserPasswordReset, user, Self(user), utcNow,
            new { resetCodePending = true },
            new { credential = "reset", completedBy = "self", sessionsRevoked = true });

    public static AuditRecord PasswordResetForced(User user, AuditActor actor, DateTime utcNow)
        => Record(AuditActions.UserPasswordResetForced, user, actor, utcNow,
            new { credential = "set" },
            new { credential = "blocked-until-reset", initiatedBy = "administrator", sessionsRevoked = true });

    public static AuditRecord PasswordChanged(User user, AuditActor actor, DateTime utcNow)
        => Record(AuditActions.UserPasswordChanged, user, actor, utcNow,
            new { credential = "set" },
            new { credential = "changed", initiatedBy = "self", sessionsRevoked = true });

    private static AuditRecord Record(
        string action, User user, AuditActor actor, DateTime utcNow, object before, object after)
        => new(action, AuditEntityTypes.User, user.Id.ToString(), actor, before, after, utcNow);
}
