using FluentValidation;
using Permissions.Application.Features.CreatePermissionRequest;
using Permissions.Domain.PermissionGrants;
using Permissions.Infrastructure.Permissions;
using Permissions.Test.Support;
using SharedKernel.Exceptions;
using static Permissions.Test.Support.TestPermissionDefinitions;

namespace Permissions.Test.Application;

// RF-ANF-01: un permiso con requisito previo y términos (como el de anfitrión) solo se puede
// pedir con el previo concedido, sus documentos y los términos aceptados.
public sealed class HostPrerequisitesTests
{
    private static readonly DateTime Ahora = new(2026, 12, 2, 12, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("aaaaaaaa-2222-2222-2222-222222222222");

    private static (CreatePermissionRequestCommandHandler Handler, FakePermissionRequestRepository Requests, Guid Matricula)
        Crear(bool verificada)
    {
        var grants = verificada
            ? new FakePermissionGrantRepository(PermissionGrant.Create(AnaId, Verified, Guid.NewGuid(), Ahora.AddDays(-1)))
            : new FakePermissionGrantRepository();
        var requests = new FakePermissionRequestRepository();
        var documents = new FakeDocumentAccess();
        var matricula = documents.Add(AnaId);
        var handler = new CreatePermissionRequestCommandHandler(
            requests, grants,
            new PermissionCatalog([new VerifiedDefinition(), new HostDefinition()]),
            new RecordingUnitOfWork(), new FixedCurrentUser(AnaId), new FixedClock(Ahora), documents: documents);
        return (handler, requests, matricula);
    }

    private static CreatePermissionRequestCommand Anfitrion(Guid matricula, bool aceptaTerminos)
        => new(Host, [new PermissionAttachmentInput("registration", matricula)], aceptaTerminos);

    [Fact]
    public async Task RF_ANF_01_sin_requisito_previo_responde_403_prerequisite_missing()
    {
        // Arrange
        var (handler, requests, matricula) = Crear(verificada: false);

        // Act
        var ex = await Record.ExceptionAsync(() =>
            handler.Handle(Anfitrion(matricula, aceptaTerminos: true), CancellationToken.None));

        // Assert
        var forbidden = Assert.IsType<ForbiddenException>(ex);
        Assert.Equal("permission.prerequisite-missing", forbidden.Code);
        Assert.Equal("Primero debes completar: Verificación de cuenta.", forbidden.Message);
        Assert.Empty(requests.Requests);
    }

    [Fact]
    public async Task RF_ANF_01_sin_aceptar_terminos_responde_400()
    {
        // Arrange
        var (handler, requests, matricula) = Crear(verificada: true);

        // Act
        var ex = await Record.ExceptionAsync(() =>
            handler.Handle(Anfitrion(matricula, aceptaTerminos: false), CancellationToken.None));

        // Assert
        var fallo = Assert.Single(Assert.IsType<ValidationException>(ex).Errors);
        Assert.Equal("AcceptTerms", fallo.PropertyName);
        Assert.Equal("Debes aceptar los términos de anfitrión.", fallo.ErrorMessage);
        Assert.Empty(requests.Requests);
    }

    [Fact]
    public async Task RF_ANF_01_con_requisitos_guarda_version_y_fecha_de_terminos()
    {
        // Arrange
        var (handler, requests, matricula) = Crear(verificada: true);

        // Act
        await handler.Handle(Anfitrion(matricula, aceptaTerminos: true), CancellationToken.None);

        // Assert
        var guardada = Assert.Single(requests.Requests);
        Assert.Equal("terminos-prueba-1", guardada.TermsVersion);
        Assert.Equal(Ahora, guardada.TermsAcceptedAt);
        Assert.Equal(matricula, Assert.Single(guardada.Attachments).DocumentId);
    }
}
