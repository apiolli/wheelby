using AccessControl.Application.Features.ChangeRole;
using AccessControl.Application.Features.DisableUser;
using AccessControl.Application.Features.EnableUser;
using AccessControl.Application.Features.EnsureAdministrator;
using AccessControl.Domain.Users;
using AccessControl.Test.TestSupport;

namespace AccessControl.Test.Application;

// RF-AUD-04: handlers reales sobre AccessControlDbContext InMemory, con el IAuditTrail real.
public sealed class UserRoleAndStatusAuditTests
{
    private static FixedCurrentUser Admin() => new(Users.AdminId, Users.AdminEmail, "Administrator");

    [Fact]
    public async Task RF_AUD_04_cambiar_rol_registra_rol_anterior_y_nuevo()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new ChangeUserRoleCommandHandler(db.Users, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new ChangeUserRoleCommand(ana.Id, "Administrator"), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.role-changed", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(Users.AdminId, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(DateTimeKind.Utc, entry.OccurredAt.Kind);
        Assert.Equal(new Dictionary<string, string> { ["role"] = "Standard" }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string> { ["role"] = "Administrator" }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_04_cambiar_al_mismo_rol_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new ChangeUserRoleCommandHandler(db.Users, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new ChangeUserRoleCommand(ana.Id, "Standard"), CancellationToken.None);

        // Assert
        Assert.Empty(await db.AuditEntriesAsync());
    }

    [Fact]
    public async Task RF_AUD_04_desactivar_registra_estado_anterior_y_nuevo()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new DisableUserCommandHandler(
            db.Users, db.Sessions, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new DisableUserCommand(ana.Id), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.disabled", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(Users.AdminId, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Active",
            ["disabledAt"] = "null",
        }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Disabled",
            ["disabledAt"] = "2026-12-03T15:30:00Z",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_04_desactivar_a_alguien_ya_desactivado_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.DesactivadoPorAdmin(Users.Activo());
        await db.SeedAsync(ana);
        var handler = new DisableUserCommandHandler(
            db.Users, db.Sessions, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new DisableUserCommand(ana.Id), CancellationToken.None);

        // Assert
        Assert.Empty(await db.AuditEntriesAsync());
    }

    [Fact]
    public async Task RF_AUD_04_desactivarse_a_si_mismo_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var admin = User.CreateAdministrator("Administrador", Email.Create(Users.AdminEmail), "hash:x", Users.Creado);
        await db.SeedAsync(admin);
        var handler = new DisableUserCommandHandler(
            db.Users, db.Sessions, new FixedCurrentUser(admin.Id, Users.AdminEmail, "Administrator"),
            new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        var ex = await Record.ExceptionAsync(() => handler.Handle(new DisableUserCommand(admin.Id), CancellationToken.None));

        // Assert
        Assert.NotNull(ex);
        Assert.Empty(await db.AuditEntriesAsync());
    }

    [Fact]
    public async Task RF_AUD_04_reactivar_registra_estado_anterior_y_nuevo()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.DesactivadoPorAdmin(Users.Activo());
        await db.SeedAsync(ana);
        var handler = new EnableUserCommandHandler(db.Users, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new EnableUserCommand(ana.Id), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.enabled", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(Users.AdminId, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Disabled",
            ["disabledAt"] = "2026-12-02T08:00:00Z",
        }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Active",
            ["disabledAt"] = "null",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_04_reactivar_a_quien_nunca_activo_registra_PendingActivation()
    {
        // Arrange
        var db = new AccessControlDb();
        var luis = Users.DesactivadoPorAdmin(Users.Pendiente());
        await db.SeedAsync(luis);
        var handler = new EnableUserCommandHandler(db.Users, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new EnableUserCommand(luis.Id), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "PendingActivation",
            ["disabledAt"] = "null",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_04_reactivar_a_alguien_ya_activo_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new EnableUserCommandHandler(db.Users, Admin(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new EnableUserCommand(ana.Id), CancellationToken.None);

        // Assert
        Assert.Empty(await db.AuditEntriesAsync());
    }

    [Fact]
    public async Task RF_AUD_04_restaurar_al_administrador_del_env_registra_al_actor_sistema()
    {
        // Arrange
        var db = new AccessControlDb();
        var admin = User.CreateAdministrator("Administrador", Email.Create(Users.AdminEmail), "hash:x", Users.Creado);
        admin.ChangeRole(Role.Standard);
        admin.Disable(Users.AdminId, Users.Desactivado);
        await db.SeedAsync(admin);
        var handler = new EnsureAdministratorCommandHandler(
            db.Users, new FakePasswordHasher(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(
            new EnsureAdministratorCommand("Administrador", Users.AdminEmail, "Clave-Del-Env-1"), CancellationToken.None);

        // Assert
        var entries = (await db.AuditEntriesAsync()).OrderBy(e => e.Action, StringComparer.Ordinal).ToList();
        Assert.Equal(new[] { "user.enabled", "user.role-changed" }, entries.Select(e => e.Action));
        Assert.All(entries, e =>
        {
            Assert.Equal("User", e.EntityType);
            Assert.Equal(admin.Id.ToString(), e.EntityId);
            Assert.Equal(Guid.Empty, e.ActorId);
            Assert.Equal("sistema", e.ActorEmail);
            Assert.Equal("System", e.ActorRole);
            Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), e.OccurredAt);
        });
        Assert.Equal(new Dictionary<string, string> { ["role"] = "Standard" }, AuditJson.Keys(entries[1].OldValues));
        Assert.Equal(new Dictionary<string, string> { ["role"] = "Administrator" }, AuditJson.Keys(entries[1].NewValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Disabled",
            ["disabledAt"] = "2026-12-02T08:00:00Z",
        }, AuditJson.Keys(entries[0].OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Active",
            ["disabledAt"] = "null",
        }, AuditJson.Keys(entries[0].NewValues));
    }

    [Fact]
    public async Task RF_AUD_04_administrador_del_env_sin_cambios_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var admin = User.CreateAdministrator("Administrador", Email.Create(Users.AdminEmail), "hash:x", Users.Creado);
        await db.SeedAsync(admin);
        var handler = new EnsureAdministratorCommandHandler(
            db.Users, new FakePasswordHasher(), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(
            new EnsureAdministratorCommand("Administrador", Users.AdminEmail, "Clave-Del-Env-1"), CancellationToken.None);

        // Assert
        Assert.Empty(await db.AuditEntriesAsync());
    }
}
