using FluentValidation;
using Permissions.Application.Features.CreatePermissionRequest;
using Permissions.Contracts;
using Permissions.Infrastructure.Permissions;
using Permissions.Test.Support;
using SharedKernel.Exceptions;
using static Permissions.Test.Support.TestPermissionDefinitions;

namespace Permissions.Test.Application;

// RF-VER-01: una solicitud adjunta exactamente los documentos que pide la definición del permiso,
// del propio usuario y del tipo admitido.
public sealed class PermissionRequestAttachmentsTests
{
    private static readonly DateTime Ahora = new(2026, 12, 2, 12, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("aaaaaaaa-1111-1111-1111-111111111111");
    private static readonly Guid BetoId = Guid.Parse("bbbbbbbb-1111-1111-1111-111111111111");

    private sealed class Escenario
    {
        public FakePermissionRequestRepository Requests { get; } = new();
        public FakePermissionGrantRepository Grants { get; } = new();
        public FakeDocumentAccess Documents { get; } = new();
        public RecordingUnitOfWork UnitOfWork { get; } = new();

        public CreatePermissionRequestCommandHandler Handler(Guid userId)
            => new(Requests, Grants,
                new PermissionCatalog([new VerifiedDefinition(), new HostDefinition(), new DemoDefinition()]),
                UnitOfWork, new FixedCurrentUser(userId), new FixedClock(Ahora), documents: Documents);
    }

    private static CreatePermissionRequestCommand Verificacion(params (string Key, Guid Id)[] adjuntos)
        => new(Verified, adjuntos.Select(a => new PermissionAttachmentInput(a.Key, a.Id)).ToList());

    private static async Task<ValidationException> Falla400(Escenario e, CreatePermissionRequestCommand comando)
    {
        var ex = await Record.ExceptionAsync(() => e.Handler(AnaId).Handle(comando, CancellationToken.None));
        var validation = Assert.IsType<ValidationException>(ex);
        Assert.Empty(e.Requests.Requests);
        Assert.Equal(0, e.UnitOfWork.SaveCount);
        return validation;
    }

    [Fact]
    public async Task RF_VER_01_solicitar_sin_adjuntos_requeridos_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var cedula = e.Documents.Add(AnaId);

        // Act
        var error = await Falla400(e, Verificacion(("id-card", cedula)));

        // Assert
        var fallo = Assert.Single(error.Errors);
        Assert.Equal("Attachments", fallo.PropertyName);
        Assert.Equal("Falta adjuntar: Licencia de prueba.", fallo.ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_adjunto_con_clave_desconocida_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var a = e.Documents.Add(AnaId);
        var b = e.Documents.Add(AnaId);
        var c = e.Documents.Add(AnaId);

        // Act
        var error = await Falla400(e, Verificacion(("id-card", a), ("license", b), ("pasaporte", c)));

        // Assert
        var fallo = Assert.Single(error.Errors);
        Assert.Equal("Attachments", fallo.PropertyName);
        Assert.Equal("Este permiso no pide el documento \"pasaporte\".", fallo.ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_clave_repetida_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var a = e.Documents.Add(AnaId);
        var b = e.Documents.Add(AnaId);

        // Act
        var error = await Falla400(e, Verificacion(("id-card", a), ("id-card", b)));

        // Assert
        var fallo = Assert.Single(error.Errors);
        Assert.Equal("Attachments", fallo.PropertyName);
        Assert.Equal("Adjuntaste dos veces Cédula de prueba.", fallo.ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_mismo_documento_en_dos_claves_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var unico = e.Documents.Add(AnaId);

        // Act
        var error = await Falla400(e, Verificacion(("id-card", unico), ("license", unico)));

        // Assert
        Assert.Equal("Un mismo documento no puede ir en dos requisitos.", Assert.Single(error.Errors).ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_documento_inexistente_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var cedula = e.Documents.Add(AnaId);

        // Act
        var error = await Falla400(e, Verificacion(("id-card", cedula), ("license", Guid.NewGuid())));

        // Assert
        Assert.Equal("El documento de Licencia de prueba no existe.", Assert.Single(error.Errors).ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_documento_ajeno_responde_403_attachment_not_owner()
    {
        // Arrange
        var e = new Escenario();
        var cedula = e.Documents.Add(AnaId);
        var deBeto = e.Documents.Add(BetoId);

        // Act
        var ex = await Record.ExceptionAsync(() =>
            e.Handler(AnaId).Handle(Verificacion(("id-card", cedula), ("license", deBeto)), CancellationToken.None));

        // Assert
        var forbidden = Assert.IsType<ForbiddenException>(ex);
        Assert.Equal(403, forbidden.StatusCode);
        Assert.Equal("permission.attachment-not-owner", forbidden.Code);
        Assert.Empty(e.Requests.Requests);
    }

    [Fact]
    public async Task RF_VER_01_tipo_no_permitido_responde_400()
    {
        // Arrange
        var e = new Escenario();
        var cedula = e.Documents.Add(AnaId);
        var word = e.Documents.Add(AnaId, "application/msword", "licencia.doc");

        // Act
        var error = await Falla400(e, Verificacion(("id-card", cedula), ("license", word)));

        // Assert
        Assert.Equal("Licencia de prueba debe ser PDF, JPG o PNG.", Assert.Single(error.Errors).ErrorMessage);
    }

    [Fact]
    public async Task RF_VER_01_solicitud_valida_guarda_los_adjuntos()
    {
        // Arrange
        var e = new Escenario();
        var cedula = e.Documents.Add(AnaId, "image/jpeg", "cedula.jpg");
        var licencia = e.Documents.Add(AnaId, "image/png", "licencia.png");

        // Act
        var id = await e.Handler(AnaId).Handle(
            Verificacion(("id-card", cedula), ("license", licencia)), CancellationToken.None);

        // Assert
        var guardada = Assert.Single(e.Requests.Requests);
        Assert.Equal(id, guardada.Id);
        Assert.Equal(
            new Dictionary<string, Guid> { ["id-card"] = cedula, ["license"] = licencia },
            guardada.Attachments.ToDictionary(a => a.Key, a => a.DocumentId));
        Assert.Null(guardada.TermsVersion);
        Assert.Null(guardada.TermsAcceptedAt);
        Assert.Equal(1, e.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task RF_VER_01_permiso_sin_requisitos_sigue_igual()
    {
        // Arrange
        var e = new Escenario();

        // Act
        var id = await e.Handler(AnaId).Handle(
            new CreatePermissionRequestCommand(PermissionCodes.DemoAction), CancellationToken.None);

        // Assert
        var guardada = Assert.Single(e.Requests.Requests);
        Assert.Equal(id, guardada.Id);
        Assert.Equal(PermissionCodes.DemoAction, guardada.PermissionCode);
        Assert.Empty(guardada.Attachments);
        Assert.Null(guardada.TermsVersion);
    }
}
