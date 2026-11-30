using AccessControl.Application.Features.ChangePassword;
using AccessControl.Application.Features.ForcePasswordReset;
using AccessControl.Application.Features.ResetPassword;
using AccessControl.Test.TestSupport;
using Audit.Contracts;

namespace AccessControl.Test.Application;

// RF-AUD-05 (y RF-CA-22): restablecer y cambiar la contraseña deja registro, sin ningún secreto.
public sealed class PasswordAuditTests
{
    private static readonly DateTime CodigoEmitido = new(2026, 12, 3, 15, 25, 0, DateTimeKind.Utc);
    private static readonly string[] ClavesProhibidas =
        ["password", "passwordHash", "newPassword", "currentPassword", "code", "token", "tokenHash", "hash", "secret"];

    private static FixedCurrentUser Admin() => new(Users.AdminId, Users.AdminEmail, "Administrator");

    // Ningún campo del registro contiene los valores secretos conocidos ni una clave prohibida.
    private static void SinSecretos(AuditEntry entry, params string[] secretos)
    {
        var campos = new[]
        {
            entry.ActorEmail, entry.ActorRole, entry.Action, entry.EntityType, entry.EntityId,
            entry.OldValues, entry.NewValues,
        };
        foreach (var secreto in secretos)
            Assert.DoesNotContain(campos, c => c.Contains(secreto, StringComparison.OrdinalIgnoreCase));

        var claves = AuditJson.Keys(entry.OldValues).Keys.Concat(AuditJson.Keys(entry.NewValues).Keys);
        Assert.DoesNotContain(claves, k => ClavesProhibidas.Contains(k, StringComparer.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task RF_AUD_05_restablecer_con_codigo_registra_que_lo_completo_el_usuario()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        ana.IssuePasswordResetToken("th:123456", CodigoEmitido);
        await db.SeedAsync(ana);
        var handler = new ResetPasswordCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("sin-uso"), new FakePasswordHasher(),
            new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(
            new ResetPasswordCommand("ana@wheelby.dev", "123456", "Nueva-Clave-123"), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.password-reset", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(ana.Id, entry.ActorId);
        Assert.Equal("ana@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Standard", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        var anterior = AuditJson.Keys(entry.OldValues);
        var nuevo = AuditJson.Keys(entry.NewValues);
        Assert.Equal(new Dictionary<string, string>
        {
            ["resetCodePending"] = "true",
        }, anterior);
        Assert.Equal(new Dictionary<string, string>
        {
            ["credential"] = "reset",
            ["completedBy"] = "self",
            ["sessionsRevoked"] = "true",
        }, nuevo);
        // El handler no sabe quién inició el flujo ni si la contraseña anterior servía: no lo afirma.
        Assert.DoesNotContain("credential", anterior.Keys);
        Assert.DoesNotContain("initiatedBy", anterior.Keys);
        Assert.DoesNotContain("initiatedBy", nuevo.Keys);
        SinSecretos(entry, "123456", "th:123456", "Nueva-Clave-123", "hash:Nueva-Clave-123", "hash:Clave-Actual-1");
    }

    [Fact]
    public async Task RF_AUD_05_el_flujo_forzado_deja_dos_registros_sin_contradecirse()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var forzar = new ForcePasswordResetCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("inutilizable-xyz", "654321"), new FakePasswordHasher(),
            new FakeEmailQueue(), new FixedClock(Users.Ahora), Admin(), db.AuditTrail);
        var completar = new ResetPasswordCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("sin-uso"), new FakePasswordHasher(),
            new FixedClock(Users.Ahora.AddMinutes(2)), db.AuditTrail);

        // Act
        await forzar.Handle(new ForcePasswordResetCommand(ana.Id), CancellationToken.None);
        await completar.Handle(
            new ResetPasswordCommand("ana@wheelby.dev", "654321", "Nueva-Clave-123"), CancellationToken.None);

        // Assert
        var entries = (await db.AuditEntriesAsync()).OrderBy(e => e.OccurredAt).ToList();
        Assert.Equal(2, entries.Count);

        var delAdministrador = entries[0];
        Assert.Equal("user.password-reset-forced", delAdministrador.Action);
        Assert.Equal(Users.AdminId, delAdministrador.ActorId);
        Assert.Equal("admin@wheelby.dev", delAdministrador.ActorEmail);
        Assert.Equal("Administrator", delAdministrador.ActorRole);
        Assert.Equal("administrator", AuditJson.Keys(delAdministrador.NewValues)["initiatedBy"]);

        var delUsuario = entries[1];
        Assert.Equal("user.password-reset", delUsuario.Action);
        Assert.Equal(ana.Id, delUsuario.ActorId);
        Assert.Equal("ana@wheelby.dev", delUsuario.ActorEmail);
        Assert.Equal("Standard", delUsuario.ActorRole);
        Assert.Equal(new Dictionary<string, string>
        {
            ["resetCodePending"] = "true",
        }, AuditJson.Keys(delUsuario.OldValues));
        Assert.DoesNotContain("credential", AuditJson.Keys(delUsuario.OldValues).Keys);
        Assert.DoesNotContain("initiatedBy", AuditJson.Keys(delUsuario.NewValues).Keys);
    }

    [Fact]
    public async Task RF_AUD_05_restablecer_con_codigo_incorrecto_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        ana.IssuePasswordResetToken("th:123456", CodigoEmitido);
        await db.SeedAsync(ana);
        var handler = new ResetPasswordCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("sin-uso"), new FakePasswordHasher(),
            new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        var ex = await Record.ExceptionAsync(() => handler.Handle(
            new ResetPasswordCommand("ana@wheelby.dev", "000000", "Nueva-Clave-123"), CancellationToken.None));

        // Assert
        Assert.NotNull(ex);
        Assert.Empty(await db.AuditEntriesAsync());
    }

    [Fact]
    public async Task RF_AUD_05_restablecimiento_forzado_registra_que_lo_inicio_el_administrador()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new ForcePasswordResetCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("inutilizable-xyz", "654321"), new FakePasswordHasher(),
            new FakeEmailQueue(), new FixedClock(Users.Ahora), Admin(), db.AuditTrail);

        // Act
        await handler.Handle(new ForcePasswordResetCommand(ana.Id), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.password-reset-forced", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(Users.AdminId, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string> { ["credential"] = "set" }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["credential"] = "blocked-until-reset",
            ["initiatedBy"] = "administrator",
            ["sessionsRevoked"] = "true",
        }, AuditJson.Keys(entry.NewValues));
        SinSecretos(entry, "654321", "th:654321", "inutilizable-xyz", "hash:inutilizable-xyz", "hash:Clave-Actual-1");
    }

    [Fact]
    public async Task RF_AUD_05_flujo_forzado_deja_un_registro_del_administrador_y_otro_del_usuario()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var forzar = new ForcePasswordResetCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("inutilizable-xyz", "654321"), new FakePasswordHasher(),
            new FakeEmailQueue(), new FixedClock(Users.Ahora), Admin(), db.AuditTrail);
        var completar = new ResetPasswordCommandHandler(
            db.Users, db.Sessions, new FakeOneTimeTokenGenerator("sin-uso"), new FakePasswordHasher(),
            new FixedClock(Users.Ahora.AddMinutes(2)), db.AuditTrail);

        // Act
        await forzar.Handle(new ForcePasswordResetCommand(ana.Id), CancellationToken.None);
        await completar.Handle(
            new ResetPasswordCommand("ana@wheelby.dev", "654321", "Nueva-Clave-123"), CancellationToken.None);

        // Assert
        var entries = (await db.AuditEntriesAsync()).OrderBy(e => e.OccurredAt).ToList();
        Assert.Equal(new[] { "user.password-reset-forced", "user.password-reset" }, entries.Select(e => e.Action));
        Assert.Equal(new[] { Users.AdminId, ana.Id }, entries.Select(e => e.ActorId));
    }

    [Fact]
    public async Task RF_AUD_05_cambiar_contrasena_registra_initiated_by_self()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new ChangePasswordCommandHandler(
            db.Users, db.Sessions, new FakePasswordHasher(), new FakeTokenIssuer(),
            new FixedCurrentUser(ana.Id, "ana@wheelby.dev", "Standard"), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        await handler.Handle(new ChangePasswordCommand("Clave-Actual-1", "Nueva-Clave-123"), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.AuditEntriesAsync());
        Assert.Equal("user.password-changed", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal(ana.Id.ToString(), entry.EntityId);
        Assert.Equal(ana.Id, entry.ActorId);
        Assert.Equal("ana@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Standard", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 12, 3, 15, 30, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string> { ["credential"] = "set" }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["credential"] = "changed",
            ["initiatedBy"] = "self",
            ["sessionsRevoked"] = "true",
        }, AuditJson.Keys(entry.NewValues));
        SinSecretos(entry, "Clave-Actual-1", "Nueva-Clave-123", "hash:Clave-Actual-1", "hash:Nueva-Clave-123", "jwt-de-prueba");
    }

    [Fact]
    public async Task RF_AUD_05_cambiar_contrasena_con_la_actual_incorrecta_no_deja_registro()
    {
        // Arrange
        var db = new AccessControlDb();
        var ana = Users.Activo();
        await db.SeedAsync(ana);
        var handler = new ChangePasswordCommandHandler(
            db.Users, db.Sessions, new FakePasswordHasher(), new FakeTokenIssuer(),
            new FixedCurrentUser(ana.Id, "ana@wheelby.dev", "Standard"), new FixedClock(Users.Ahora), db.AuditTrail);

        // Act
        var ex = await Record.ExceptionAsync(() => handler.Handle(
            new ChangePasswordCommand("No-Es-La-Clave-9", "Nueva-Clave-123"), CancellationToken.None));

        // Assert
        Assert.NotNull(ex);
        Assert.Empty(await db.AuditEntriesAsync());
    }
}
