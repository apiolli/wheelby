using Audit.Contracts;

namespace Audit.Test.Domain;

// RF-AUD-01 y RF-AUD-05: la fábrica valida todos los campos y rechaza claves prohibidas.
public sealed class AuditEntryTests
{
    private static readonly DateTime Ahora = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid ActorId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    // Datos válidos; cada prueba cambia uno solo.
    private sealed record Datos(
        DateTime OccurredAt,
        Guid ActorId,
        string? ActorEmail,
        string? ActorRole,
        string? Action,
        string? EntityType,
        string? EntityId,
        string? OldValues,
        string? NewValues);

    private static readonly Datos Validos = new(
        Ahora, ActorId, "admin@wheelby.dev", "Administrator", "user.role-changed", "User",
        "11111111-1111-1111-1111-111111111111", "{\"role\":\"Standard\"}", "{\"role\":\"Administrator\"}");

    private static AuditEntry Crear(Datos d) => AuditEntry.Create(
        d.OccurredAt, d.ActorId, d.ActorEmail, d.ActorRole, d.Action,
        d.EntityType, d.EntityId, d.OldValues, d.NewValues);

    [Fact]
    public void RF_AUD_01_crear_con_todos_los_campos_conserva_cada_valor()
    {
        // Arrange (en Validos)

        // Act
        var entry = Crear(Validos);

        // Assert
        Assert.NotEqual(Guid.Empty, entry.Id);
        Assert.Equal(Ahora, entry.OccurredAt);
        Assert.Equal(ActorId, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal("user.role-changed", entry.Action);
        Assert.Equal("User", entry.EntityType);
        Assert.Equal("11111111-1111-1111-1111-111111111111", entry.EntityId);
        Assert.Equal("{\"role\":\"Standard\"}", entry.OldValues);
        Assert.Equal("{\"role\":\"Administrator\"}", entry.NewValues);
    }

    [Fact]
    public void RF_AUD_01_crear_sin_fecha_es_rechazado()
    {
        // Arrange
        var datos = Validos with { OccurredAt = default };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Fact]
    public void RF_AUD_01_crear_con_fecha_que_no_es_utc_es_rechazado()
    {
        // Arrange
        var datos = Validos with { OccurredAt = new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Local) };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Fact]
    public void RF_AUD_01_crear_sin_actor_es_rechazado()
    {
        // Arrange
        var datos = Validos with { ActorId = Guid.Empty };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Fact]
    public void RF_AUD_01_crear_con_el_actor_del_sistema_es_valido()
    {
        // Arrange
        var datos = Validos with { ActorId = Guid.Empty, ActorEmail = "sistema", ActorRole = "System" };

        // Act
        var entry = Crear(datos);

        // Assert
        Assert.Equal(Guid.Empty, entry.ActorId);
        Assert.Equal("sistema", entry.ActorEmail);
        Assert.Equal("System", entry.ActorRole);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void RF_AUD_01_crear_sin_correo_del_actor_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { ActorEmail = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void RF_AUD_01_crear_sin_rol_del_actor_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { ActorRole = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void RF_AUD_01_crear_sin_accion_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { Action = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void RF_AUD_01_crear_sin_tipo_de_entidad_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { EntityType = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void RF_AUD_01_crear_sin_id_de_entidad_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { EntityId = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("\"texto\"")]
    [InlineData("{no es json")]
    public void RF_AUD_01_crear_sin_valor_anterior_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { OldValues = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("42")]
    [InlineData("{no es json")]
    public void RF_AUD_01_crear_sin_valor_nuevo_es_rechazado(string? valor)
    {
        // Arrange
        var datos = Validos with { NewValues = valor };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Fact]
    public void RF_AUD_01_crear_con_accion_de_101_caracteres_es_rechazado()
    {
        // Arrange
        var datos = Validos with { Action = new string('a', 101) };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Theory]
    [InlineData("password")]
    [InlineData("PASSWORD")]
    [InlineData("code")]
    [InlineData("CODE")]
    [InlineData("token")]
    [InlineData("TOKEN")]
    [InlineData("hash")]
    [InlineData("HASH")]
    [InlineData("passwordHash")]
    [InlineData("newPassword")]
    [InlineData("currentPassword")]
    [InlineData("tokenHash")]
    [InlineData("secret")]
    public void RF_AUD_05_valores_con_clave_prohibida_son_rechazados(string clave)
    {
        // Arrange
        var anterior = Validos with { OldValues = $"{{\"{clave}\":\"x\"}}" };
        var nuevo = Validos with { NewValues = $"{{\"{clave}\":\"x\"}}" };

        // Act
        var exAnterior = Record.Exception(() => Crear(anterior));
        var exNuevo = Record.Exception(() => Crear(nuevo));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(exAnterior);
        Assert.IsType<InvalidAuditEntryException>(exNuevo);
    }

    [Fact]
    public void RF_AUD_05_clave_prohibida_anidada_tambien_es_rechazada()
    {
        // Arrange
        var datos = Validos with { NewValues = "{\"user\":{\"Token\":\"x\"}}" };

        // Act
        var ex = Record.Exception(() => Crear(datos));

        // Assert
        Assert.IsType<InvalidAuditEntryException>(ex);
    }

    [Fact]
    public void RF_AUD_05_claves_que_solo_contienen_la_palabra_son_validas()
    {
        // Arrange: "credential" y "resetCodePending" describen el estado sin guardar el secreto.
        var datos = Validos with { NewValues = "{\"credential\":\"reset\",\"resetCodePending\":true}" };

        // Act
        var entry = Crear(datos);

        // Assert
        Assert.Equal("{\"credential\":\"reset\",\"resetCodePending\":true}", entry.NewValues);
    }
}
