using System.Security.Claims;
using AccessControl.Contracts;
using AccessControl.Infrastructure;
using Audit.Infrastructure;
using Documents.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Notifications.Infrastructure;
using Permissions.Infrastructure;
using Wheelby.Infrastructure;

namespace Audit.Test.Infrastructure;

// RF-AUD-06 y 07: rutas sin levantar la aplicación. Se leen las DataSources del propio app
// (AGENTS.md §8: el EndpointDataSource del contenedor sigue vacío sin arrancar).
public sealed class AuditEndpointRouteTests
{
    private static readonly string[] MetodosDeEscritura = ["POST", "PUT", "PATCH", "DELETE"];

    // Todos los módulos mapeados, como en Program.cs.
    private static List<RouteEndpoint> TodosLosEndpoints()
    {
        var builder = WebApplication.CreateBuilder();
        // ISender registrado para que la inferencia de parámetros lo trate como servicio.
        builder.Services.AddMediatR(cfg => cfg.RegisterServicesFromAssemblyContaining<AuditEndpointRouteTests>());
        var app = builder.Build();

        app.MapAccessControlEndpoints();
        app.MapPermissionsEndpoints();
        app.MapNotificationsEndpoints();
        app.MapWheelbyEndpoints();
        app.MapDocumentsEndpoints();
        app.MapAuditEndpoints();

        return ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(ds => ds.Endpoints)
            .OfType<RouteEndpoint>()
            .ToList();
    }

    private static string Pattern(RouteEndpoint e) => (e.RoutePattern.RawText ?? "").TrimEnd('/');

    private static IEnumerable<string> Metodos(RouteEndpoint e)
        => e.Metadata.OfType<HttpMethodMetadata>().SelectMany(m => m.HttpMethods);

    [Fact]
    public void RF_AUD_06_ninguna_operacion_expuesta_modifica_o_borra_el_historial()
    {
        // Arrange
        var endpoints = TodosLosEndpoints();

        // Act
        var historial = endpoints
            .Where(e => Pattern(e).StartsWith("/admin/audit", StringComparison.OrdinalIgnoreCase))
            .Select(e => $"{string.Join(",", Metodos(e))} {Pattern(e)}")
            .OrderBy(r => r, StringComparer.Ordinal)
            .ToList();
        var escriturasConAudit = endpoints
            .Where(e => Pattern(e).Contains("audit", StringComparison.OrdinalIgnoreCase))
            .Where(e => Metodos(e).Any(m => MetodosDeEscritura.Contains(m, StringComparer.OrdinalIgnoreCase)))
            .Select(Pattern)
            .ToList();

        // Assert
        Assert.True(endpoints.Count > 2);
        Assert.Equal(new[] { "GET /admin/audit", "GET /admin/audit/{id:guid}" }, historial);
        Assert.Empty(escriturasConAudit);
    }

    [Fact]
    public void RF_AUD_07_rutas_del_historial_exigen_la_politica_de_administrador()
    {
        // Arrange
        var endpoints = TodosLosEndpoints();

        // Act
        var historial = endpoints
            .Where(e => Pattern(e).StartsWith("/admin/audit", StringComparison.OrdinalIgnoreCase))
            .ToList();

        // Assert
        Assert.Equal(2, historial.Count);
        Assert.All(historial, e => Assert.Contains(
            e.Metadata.OfType<AuthorizeAttribute>(),
            a => a.Policy == AccessControlPolicies.RequireAdministrator));
    }

    // RD-06: se evalúa la política real que registra AddAccessControl, la misma que usa la API,
    // con la política que declaran las rutas del historial. Sin levantar la aplicación (RD-12).
    private static async Task<AuthorizationResult> AutorizarHistorialComo(string rol)
    {
        var configuracion = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Postgres"] = "Host=localhost;Database=pruebas",
                ["App:ActivationUrl"] = "http://localhost/auth/activate",
                ["Jwt:Key"] = "clave-de-prueba-solo-para-autorizacion-0123456789",
                ["Jwt:Issuer"] = "pruebas",
                ["Jwt:Audience"] = "pruebas",
            })
            .Build();
        var servicios = new ServiceCollection()
            .AddLogging()
            .AddSingleton<IConfiguration>(configuracion);
        servicios.AddAccessControl(configuracion);
        await using var proveedor = servicios.BuildServiceProvider();

        var politica = TodosLosEndpoints()
            .Where(e => Pattern(e).StartsWith("/admin/audit", StringComparison.OrdinalIgnoreCase))
            .SelectMany(e => e.Metadata.OfType<AuthorizeAttribute>())
            .Select(a => a.Policy!)
            .Distinct()
            .Single();
        var usuario = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, "11111111-1111-1111-1111-111111111111"), new Claim(ClaimTypes.Role, rol)],
            authenticationType: "Bearer"));

        return await proveedor.GetRequiredService<IAuthorizationService>().AuthorizeAsync(usuario, null, politica);
    }

    [Fact]
    public async Task RF_AUD_07_estandar_no_consulta_el_historial()
    {
        // Arrange
        const string rol = "Standard";

        // Act
        var resultado = await AutorizarHistorialComo(rol);

        // Assert
        Assert.False(resultado.Succeeded);
    }

    [Fact]
    public async Task RF_AUD_07_administrador_consulta_el_historial()
    {
        // Arrange
        const string rol = "Administrator";

        // Act
        var resultado = await AutorizarHistorialComo(rol);

        // Assert
        Assert.True(resultado.Succeeded);
    }
}
