using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Wheelby.Infrastructure;

namespace Wheelby.Test.Infrastructure;

// RF-CAT-06: GET /cities existe y no exige sesión. Se leen las DataSources del propio app, sin
// arrancarla (AGENTS.md §8).
public sealed class CitiesEndpointRouteTests
{
    [Fact]
    public void RF_CAT_06_get_cities_existe_y_es_anonimo()
    {
        // Arrange
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddScoped<MediatR.ISender>(_ => throw new NotSupportedException());
        var app = builder.Build();
        app.MapWheelbyEndpoints();

        // Act
        var endpoints = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(ds => ds.Endpoints)
            .OfType<RouteEndpoint>()
            .Where(e => e.RoutePattern.RawText == "/cities")
            .ToList();

        // Assert
        var cities = Assert.Single(endpoints);
        Assert.Equal(["GET"], cities.Metadata.OfType<HttpMethodMetadata>().Single().HttpMethods);
        Assert.NotEmpty(cities.Metadata.OfType<IAllowAnonymous>());
        Assert.Empty(cities.Metadata.OfType<AuthorizeAttribute>());
    }
}
