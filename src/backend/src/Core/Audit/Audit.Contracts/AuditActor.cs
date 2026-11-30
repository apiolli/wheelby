namespace Audit.Contracts;

// Instantánea de quien actuó: si después cambia su correo o su rol, el registro no cambia.
public sealed record AuditActor(Guid Id, string Email, string Role)
{
    public const string SystemRole = "System";

    // Cambios automáticos, como restaurar al Administrador del .env.
    public static AuditActor System { get; } = new(Guid.Empty, "sistema", SystemRole);
}
