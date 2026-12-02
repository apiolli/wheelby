using System.Net;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SharedKernel.Exceptions;
using Wheelby.Application.Features.SearchAvailableVehicles;
using Wheelby.Infrastructure.ExchangeRates;
using Wheelby.Test.TestSupport;

// RD-08: sin clave, o con una clave que el servicio rechaza, la búsqueda con currency se
// rechaza de forma controlada (503 con code). Un servicio caído o sin cuota no rechaza: sigue
// respondiendo en DOP (lo cubre SearchAvailableVehiclesCurrencyTests).
public class ExchangeRateKeyRejectionTests
{
    private static readonly DateTime Desde = new(2026, 11, 5, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Hasta = new(2026, 11, 7, 10, 0, 0, DateTimeKind.Utc);

    private static ExchangeRateApiProvider CrearProveedor(StubHttpMessageHandler stub, string? apiKey)
    {
        var http = new HttpClient(stub) { BaseAddress = new Uri("https://v6.exchangerate-api.com/v6/") };
        var options = Options.Create(new ExchangeRateOptions { ApiKey = apiKey, TimeoutSeconds = 5, CacheMinutes = 60 });
        return new ExchangeRateApiProvider(
            http, options, new MemoryCache(new MemoryCacheOptions()),
            NullLogger<ExchangeRateApiProvider>.Instance);
    }

    private static SearchAvailableVehiclesQueryHandler CrearHandler(FakeExchangeRateProvider proveedor)
    {
        var readStore = new InMemoryVehicleReadStore();
        readStore.AgregarVehiculo(Guid.NewGuid(), Guid.NewGuid(), "KEY-001");
        return new SearchAvailableVehiclesQueryHandler(
            readStore, new MutableCurrentUser(Guid.NewGuid()), proveedor,
            NullLogger<SearchAvailableVehiclesQueryHandler>.Instance);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task RD_08_Sin_clave_el_proveedor_lanza_503_con_code_missing_key(string? apiKey)
    {
        // Arrange
        var stub = StubHttpMessageHandler.Json(HttpStatusCode.OK, "{}");
        var proveedor = CrearProveedor(stub, apiKey);

        // Act
        var ex = await Record.ExceptionAsync(() => proveedor.GetRateAsync("DOP", "USD", CancellationToken.None));

        // Assert
        var unavailable = Assert.IsType<ServiceUnavailableException>(ex);
        Assert.Equal(503, unavailable.StatusCode);
        Assert.Equal("exchange-rate.missing-key", unavailable.Code);
    }

    [Theory]
    [InlineData("invalid-key")]
    [InlineData("inactive-account")]
    public async Task RD_08_Clave_rechazada_el_proveedor_lanza_503_con_code_rejected_key(string errorType)
    {
        // Arrange
        var stub = StubHttpMessageHandler.Json(
            HttpStatusCode.Forbidden, $$"""{"result":"error","error-type":"{{errorType}}"}""");
        var proveedor = CrearProveedor(stub, "tu_clave_de_exchangerate_api");

        // Act
        var ex = await Record.ExceptionAsync(() => proveedor.GetRateAsync("DOP", "USD", CancellationToken.None));

        // Assert
        var unavailable = Assert.IsType<ServiceUnavailableException>(ex);
        Assert.Equal("exchange-rate.rejected-key", unavailable.Code);
    }

    [Fact]
    public async Task RD_08_Cuota_agotada_no_lleva_code_de_clave()
    {
        // Arrange
        var stub = StubHttpMessageHandler.Json(
            HttpStatusCode.TooManyRequests, """{"result":"error","error-type":"quota-reached"}""");
        var proveedor = CrearProveedor(stub, "clave-de-prueba");

        // Act
        var ex = await Record.ExceptionAsync(() => proveedor.GetRateAsync("DOP", "USD", CancellationToken.None));

        // Assert
        var unavailable = Assert.IsType<ServiceUnavailableException>(ex);
        Assert.Null(unavailable.Code);
    }

    [Theory]
    [InlineData("exchange-rate.missing-key")]
    [InlineData("exchange-rate.rejected-key")]
    public async Task RD_08_Busqueda_con_currency_sin_clave_valida_se_rechaza_con_503(string code)
    {
        // Arrange
        var proveedor = new FakeExchangeRateProvider(
            failWith: new ServiceUnavailableException("sin clave", code));
        var handler = CrearHandler(proveedor);

        // Act
        var ex = await Record.ExceptionAsync(() =>
            handler.Handle(new SearchAvailableVehiclesQuery(Desde, Hasta, Currency: "USD"), CancellationToken.None));

        // Assert
        var unavailable = Assert.IsType<ServiceUnavailableException>(ex);
        Assert.Equal(503, unavailable.StatusCode);
        Assert.Equal(code, unavailable.Code);
        Assert.Equal(1, proveedor.Calls);
    }

    [Fact]
    public async Task RD_08_Busqueda_sin_currency_no_se_rechaza_aunque_falte_la_clave()
    {
        // Arrange
        var proveedor = new FakeExchangeRateProvider(
            failWith: new ServiceUnavailableException("sin clave", "exchange-rate.missing-key"));
        var handler = CrearHandler(proveedor);

        // Act
        var resultado = await handler.Handle(
            new SearchAvailableVehiclesQuery(Desde, Hasta), CancellationToken.None);

        // Assert
        Assert.Single(resultado.Items);
        Assert.Equal(0, proveedor.Calls);
    }
}
