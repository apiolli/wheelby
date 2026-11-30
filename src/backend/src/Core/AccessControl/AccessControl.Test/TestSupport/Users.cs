using AccessControl.Domain.Users;

namespace AccessControl.Test.TestSupport;

// Fechas, ids y usuarios de prueba para el Arrange.
internal static class Users
{
    public static readonly DateTime Creado = new(2026, 12, 1, 8, 0, 0, DateTimeKind.Utc);
    public static readonly DateTime Desactivado = new(2026, 12, 2, 8, 0, 0, DateTimeKind.Utc);
    public static readonly DateTime Ahora = new(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc);

    public static readonly Guid AdminId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    public const string AdminEmail = "admin@wheelby.dev";

    public static User Activo(string email = "ana@wheelby.dev", string passwordHash = "hash:Clave-Actual-1")
    {
        var user = User.Create("Ana Pérez", Email.Create(email), passwordHash, Creado);
        user.IssueActivationToken("th:activacion", Creado);
        user.Activate("th:activacion", Creado);
        return user;
    }

    public static User Pendiente(string email = "luis@wheelby.dev")
        => User.Create("Luis Gómez", Email.Create(email), "hash:Clave-Actual-1", Creado);

    public static User DesactivadoPorAdmin(User user)
    {
        user.Disable(AdminId, Desactivado);
        return user;
    }
}
