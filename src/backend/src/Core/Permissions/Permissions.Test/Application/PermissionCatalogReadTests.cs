using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Notifications.Contracts;
using Permissions.Application.DTOs;
using Permissions.Application.Features.DescribePermissionRequests;
using Permissions.Application.Features.GetPermissionCatalog;
using Permissions.Application.Features.ListMyPermissions;
using Permissions.Domain.PermissionGrants;
using Permissions.Domain.PermissionRequests;
using Permissions.Infrastructure;
using Permissions.Infrastructure.Notifiers;
using Permissions.Infrastructure.Permissions;
using Permissions.Infrastructure.Persistence;
using Permissions.Test.Support;
using static Permissions.Test.Support.TestPermissionDefinitions;

namespace Permissions.Test.Application;

// RF-VER-03, 04 y 06: lo que la interfaz lee de Permissions (solicitudes con adjuntos, catálogo con
// requisitos y permisos propios) y el nombre visible en las notificaciones.
public sealed class PermissionCatalogReadTests
{
    private static readonly DateTime Ahora = new(2026, 12, 2, 12, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("aaaaaaaa-4444-4444-4444-444444444444");
    private static readonly Guid BetoId = Guid.Parse("bbbbbbbb-4444-4444-4444-444444444444");

    private static PermissionCatalog Catalogo()
        => new([new VerifiedDefinition(), new HostDefinition(), new DemoDefinition()]);

    [Fact]
    public async Task RF_VER_03_dto_marca_missing_si_el_documento_ya_no_existe()
    {
        // Arrange
        var db = PermissionsDb.CreaContexto();
        var documents = new FakeDocumentAccess();
        var cedula = documents.Add(AnaId, "image/jpeg", "cedula.jpg");
        var licencia = documents.Add(AnaId, "application/pdf", "licencia.pdf");
        var solicitud = PermissionRequest.Create(AnaId, Verified, Ahora,
            new Dictionary<string, Guid> { ["id-card"] = cedula, ["license"] = licencia });
        db.PermissionRequests.Add(solicitud);
        await db.SaveChangesAsync();
        documents.Remove(licencia);
        var resumen = new PermissionRequestSummaryDTO(
            solicitud.Id, AnaId, Verified, "Pending", null, Ahora, null, null);
        var handler = new DescribePermissionRequestsQueryHandler(
            new PermissionRequestExtrasStore(db), Catalogo(), documents);

        // Act
        var dto = Assert.Single(await handler.Handle(
            new DescribePermissionRequestsQuery([resumen]), CancellationToken.None));

        // Assert
        Assert.Equal("Verificación de cuenta", dto.DisplayName);
        Assert.Equal(
            [
                new PermissionRequestAttachmentDTO("id-card", "Cédula de prueba", cedula, "cedula.jpg", "image/jpeg", false),
                new PermissionRequestAttachmentDTO("license", "Licencia de prueba", licencia, null, null, true),
            ],
            dto.Attachments);
    }

    [Fact]
    public async Task RF_VER_04_catalogo_expone_requisitos()
    {
        // Arrange
        var handler = new GetPermissionCatalogQueryHandler(Catalogo());

        // Act
        var catalogo = await handler.Handle(new GetPermissionCatalogQuery(), CancellationToken.None);

        // Assert
        Assert.Equal(["core.demo-action", "test.host", "test.verified"], catalogo.Select(d => d.Code));
        var anfitrion = catalogo.Single(d => d.Code == "test.host");
        Assert.Equal("Anfitrión", anfitrion.DisplayName);
        Assert.Equal(["test.verified"], anfitrion.PrerequisiteCodes);
        Assert.Equal("terminos-prueba-1", anfitrion.TermsVersion);
        var matricula = Assert.Single(anfitrion.RequiredAttachments);
        Assert.Equal("registration", matricula.Key);
        Assert.Equal("Matrícula de prueba", matricula.Label);
        Assert.Equal(["application/pdf", "image/jpeg", "image/png"], matricula.AllowedContentTypes);
        var demo = catalogo.Single(d => d.Code == "core.demo-action");
        Assert.Equal("core.demo-action", demo.DisplayName);
        Assert.Empty(demo.RequiredAttachments);
        Assert.Null(demo.TermsVersion);
    }

    [Fact]
    public async Task RF_VER_04_mine_devuelve_solo_los_concedidos_del_usuario()
    {
        // Arrange
        var db = PermissionsDb.CreaContexto();
        db.PermissionGrants.AddRange(
            PermissionGrant.Create(AnaId, Verified, Guid.NewGuid(), Ahora),
            PermissionGrant.Create(AnaId, "core.demo-action", Guid.NewGuid(), Ahora),
            PermissionGrant.Create(BetoId, Host, Guid.NewGuid(), Ahora));
        await db.SaveChangesAsync();
        var handler = new ListMyPermissionsQueryHandler(new PermissionGrantRepository(db), new FixedCurrentUser(AnaId));

        // Act
        var mios = await handler.Handle(new ListMyPermissionsQuery(), CancellationToken.None);

        // Assert
        Assert.Equal(["core.demo-action", "test.verified"], mios.Codes);
    }

    [Fact]
    public void RF_VER_04_rutas_catalog_y_mine_existen_y_exigen_sesion()
    {
        // Arrange
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddScoped<MediatR.ISender>(_ => throw new NotSupportedException());
        var app = builder.Build();
        app.MapPermissionsEndpoints();

        // Act
        var rutas = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(ds => ds.Endpoints)
            .OfType<RouteEndpoint>()
            .Where(e => e.RoutePattern.RawText is "/permissions/catalog" or "/permissions/mine")
            .ToList();

        // Assert
        Assert.Equal(
            ["GET /permissions/catalog", "GET /permissions/mine"],
            rutas.Select(e => $"{e.Metadata.OfType<HttpMethodMetadata>().Single().HttpMethods.Single()} {e.RoutePattern.RawText}")
                .OrderBy(r => r, StringComparer.Ordinal));
        Assert.All(rutas, e => Assert.NotEmpty(e.Metadata.OfType<AuthorizeAttribute>()));
    }

    [Fact]
    public async Task RF_VER_06_notificacion_usa_el_nombre_visible()
    {
        // Arrange
        var publicador = new SpyPublisher();
        var notifier = new PermissionRequestNotifier(
            publicador, null, NullLogger<PermissionRequestNotifier>.Instance, Catalogo());
        var solicitud = PermissionRequest.Create(AnaId, Verified, Ahora);

        // Act
        await notifier.RequestCreatedAsync(solicitud, CancellationToken.None);

        // Assert
        var aviso = Assert.Single(publicador.Mensajes);
        Assert.Contains("Verificación de cuenta", aviso.Title);
        Assert.DoesNotContain("test.verified", aviso.Title);
        Assert.DoesNotContain("test.verified", aviso.Message);
    }

    private sealed class SpyPublisher : INotificationPublisher
    {
        public List<NotificationMessage> Mensajes { get; } = [];

        public Task PublishAsync(NotificationMessage message, IReadOnlyCollection<Guid> recipientIds,
            CancellationToken cancellationToken = default)
        {
            Mensajes.Add(message);
            return Task.CompletedTask;
        }

        public Task PublishToAdministratorsAsync(NotificationMessage message, IReadOnlyCollection<Guid> excludeUserIds,
            CancellationToken cancellationToken = default)
        {
            Mensajes.Add(message);
            return Task.CompletedTask;
        }
    }
}
