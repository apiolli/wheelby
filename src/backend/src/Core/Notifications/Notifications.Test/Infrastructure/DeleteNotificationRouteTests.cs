using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Notifications.Infrastructure;

namespace Notifications.Test.Infrastructure;

// RF-NOT-14: las dos rutas DELETE existen y exigen sesión. Se leen las DataSources del propio
// app, sin arrancarla (AGENTS.md §8).
public sealed class DeleteNotificationRouteTests
{
    [Fact]
    public void RF_NOT_14_rutas_de_eliminar_existen_y_exigen_sesion()
    {
        // Arrange
        var app = WebApplication.CreateBuilder().Build();
        app.MapNotificationsEndpoints();

        // Act
        var endpoints = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(ds => ds.Endpoints)
            .OfType<RouteEndpoint>()
            .Where(e => e.Metadata.OfType<HttpMethodMetadata>().Single().HttpMethods.Contains("DELETE"))
            .ToList();

        // Assert
        Assert.Equal(
            new[] { "/notifications/read", "/notifications/{id:guid}" },
            endpoints.Select(e => e.RoutePattern.RawText).OrderBy(r => r, StringComparer.Ordinal));
        Assert.All(endpoints, e => Assert.NotEmpty(e.Metadata.OfType<AuthorizeAttribute>()));
        // La restricción :guid es la que impide que "read" se tome como un {id}.
        var porId = endpoints.Single(e => e.RoutePattern.RawText == "/notifications/{id:guid}");
        Assert.Equal("guid", Assert.Single(porId.RoutePattern.ParameterPolicies["id"]).Content);
    }
}
