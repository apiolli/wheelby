using Microsoft.Extensions.Logging.Abstractions;
using Wheelby.Application.Features.PublishVehicle;
using Wheelby.Application.Features.SearchAvailableVehicles;
using Wheelby.Application.Features.UpdateVehicle;
using Wheelby.Domain.Vehicles;
using Wheelby.Infrastructure.Persistence;
using Wheelby.Test.TestSupport;

namespace Wheelby.Test.Application;

// RF-CAT-03 y 04: la ciudad del vehículo sale del catálogo al publicar, editar y buscar.
public sealed class VehicleCityCatalogTests
{
    private static readonly DateTime Ahora = new(2026, 12, 2, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Desde = new(2026, 12, 10, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Hasta = new(2026, 12, 12, 10, 0, 0, DateTimeKind.Utc);

    private static PublishVehicleCommand Publicar(string? ciudad)
        => new("Toyota", "Corolla", 2020, "CAT-001", 1500m, VehicleType.Car, ciudad);

    [Fact]
    public void RF_CAT_03_publicar_sin_ciudad_responde_400()
    {
        // Arrange
        var validator = new PublishVehicleCommandValidator();

        // Act
        var resultado = validator.Validate(Publicar(null));

        // Assert
        var error = Assert.Single(resultado.Errors, e => e.PropertyName == "City");
        Assert.Equal("La ciudad es obligatoria.", error.ErrorMessage);
    }

    [Fact]
    public void RF_CAT_03_publicar_con_ciudad_fuera_del_catalogo_responde_400()
    {
        // Arrange
        var validator = new PublishVehicleCommandValidator();

        // Act
        var resultado = validator.Validate(Publicar("Narnia"));

        // Assert
        var error = Assert.Single(resultado.Errors, e => e.PropertyName == "City");
        Assert.Equal("La ciudad debe ser un municipio de la República Dominicana.", error.ErrorMessage);
    }

    [Fact]
    public async Task RF_CAT_03_publicar_guarda_el_nombre_canonico()
    {
        // Arrange
        var vehicles = new InMemoryVehicleRepository();
        var usuario = new MutableCurrentUser(Guid.NewGuid(), "Standard");
        var permisos = new FakePermissionChecker();
        permisos.Grant(usuario.Id, "wheelby.publish-vehicle");
        var handler = new PublishVehicleCommandHandler(
            vehicles, new WheelbyRecordingUnitOfWork(), permisos, usuario, new FixedClock(Ahora));

        // Act
        await handler.Handle(Publicar("santiago"), CancellationToken.None);

        // Assert
        Assert.Equal("Santiago de los Caballeros", Assert.Single(vehicles.Vehicles).City);
    }

    [Fact]
    public void RF_CAT_03_editar_con_ciudad_fuera_del_catalogo_responde_400()
    {
        // Arrange
        var validator = new UpdateVehicleCommandValidator();
        var comando = new UpdateVehicleCommand(
            Guid.NewGuid(), "Toyota", "Corolla", 2020, "CAT-001", 1500m, VehicleType.Car, "Narnia", null);

        // Act
        var resultado = validator.Validate(comando);

        // Assert
        var error = Assert.Single(resultado.Errors, e => e.PropertyName == "City");
        Assert.Equal("La ciudad debe ser un municipio de la República Dominicana.", error.ErrorMessage);
    }

    [Fact]
    public void RF_CAT_04_buscar_con_ciudad_desconocida_responde_400()
    {
        // Arrange
        var validator = new SearchAvailableVehiclesQueryValidator();

        // Act
        var resultado = validator.Validate(new SearchAvailableVehiclesQuery(Desde, Hasta, City: "Narnia"));

        // Assert
        var error = Assert.Single(resultado.Errors, e => e.PropertyName == "City");
        Assert.Equal("No conocemos ese municipio.", error.ErrorMessage);
    }

    [Fact]
    public async Task RF_CAT_04_buscar_por_alias_encuentra_el_vehiculo()
    {
        // Arrange: un vehículo guardado con el nombre oficial y otro en otro municipio.
        var db = WheelbyDb.CreaContexto();
        var enSantiago = Vehicle.Create(Guid.NewGuid(), "Honda", "Fit", 2021, "SAN-001", 1200m, Ahora,
            VehicleType.Car, "Santiago de los Caballeros");
        var enBonao = Vehicle.Create(Guid.NewGuid(), "Kia", "Rio", 2021, "BON-001", 1100m, Ahora,
            VehicleType.Car, "Bonao");
        db.Vehicles.AddRange(enSantiago, enBonao);
        await db.SaveChangesAsync();
        var handler = new SearchAvailableVehiclesQueryHandler(
            new VehicleReadStore(db), new MutableCurrentUser(Guid.NewGuid()), new FakeExchangeRateProvider(),
            NullLogger<SearchAvailableVehiclesQueryHandler>.Instance);

        // Act
        var resultado = await handler.Handle(
            new SearchAvailableVehiclesQuery(Desde, Hasta, City: "SANTIAGO"), CancellationToken.None);

        // Assert
        Assert.Equal(enSantiago.Id, Assert.Single(resultado.Items).Id);
    }
}
