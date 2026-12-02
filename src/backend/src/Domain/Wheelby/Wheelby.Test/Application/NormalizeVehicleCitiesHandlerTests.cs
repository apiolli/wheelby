using Wheelby.Application.Abstractions;
using Wheelby.Application.Features.NormalizeVehicleCities;
using Wheelby.Domain.Vehicles;
using Wheelby.Test.TestSupport;

namespace Wheelby.Test.Application;

// RF-CAT-05: normalizar la ciudad de los vehículos existentes al arrancar.
public sealed class NormalizeVehicleCitiesHandlerTests
{
    private static readonly DateTime Creado = new(2026, 11, 1, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Arranque = new(2026, 12, 2, 8, 0, 0, DateTimeKind.Utc);

    private sealed class ListVehicleCityStore(IReadOnlyList<Vehicle> vehicles) : IVehicleCityStore
    {
        public Task<IReadOnlyList<Vehicle>> ListWithCityAsync(CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<Vehicle>>(vehicles.Where(v => v.City != null).ToList());
    }

    private static Vehicle ConCiudad(string placa, string? ciudad)
        => Vehicle.Create(Guid.NewGuid(), "Toyota", "Corolla", 2020, placa, 1500m, Creado,
            VehicleType.Car, ciudad, "Descripción");

    [Fact]
    public async Task RF_CAT_05_normalizar_corrige_alias_y_deja_los_desconocidos()
    {
        // Arrange
        var alias = ConCiudad("N-001", "santiago");
        var sinTilde = ConCiudad("N-002", "HIGUEY");
        var canonico = ConCiudad("N-003", "Bonao");
        var desconocido = ConCiudad("N-004", "Narnia");
        var sinCiudad = ConCiudad("N-005", null);
        var unitOfWork = new WheelbyRecordingUnitOfWork();
        var handler = new NormalizeVehicleCitiesCommandHandler(
            new ListVehicleCityStore([alias, sinTilde, canonico, desconocido, sinCiudad]),
            unitOfWork, new FixedClock(Arranque));

        // Act
        var resultado = await handler.Handle(new NormalizeVehicleCitiesCommand(), CancellationToken.None);

        // Assert
        Assert.Equal(2, resultado.Updated);
        Assert.Equal([desconocido.Id], resultado.Unresolved);
        Assert.Equal("Santiago de los Caballeros", alias.City);
        Assert.Equal("Higüey", sinTilde.City);
        Assert.Equal("Bonao", canonico.City);
        Assert.Equal("Narnia", desconocido.City);
        Assert.Null(sinCiudad.City);
        // El resto de los campos no cambia.
        Assert.Equal("N-001", alias.Plate);
        Assert.Equal(1500m, alias.PricePerDay);
        Assert.Equal("Descripción", alias.Description);
        Assert.Equal(1, unitOfWork.SaveCount);
    }

    [Fact]
    public async Task RF_CAT_05_normalizar_dos_veces_no_cambia_nada()
    {
        // Arrange
        var alias = ConCiudad("N-001", "santiago");
        var desconocido = ConCiudad("N-002", "Narnia");
        var unitOfWork = new WheelbyRecordingUnitOfWork();
        var handler = new NormalizeVehicleCitiesCommandHandler(
            new ListVehicleCityStore([alias, desconocido]), unitOfWork, new FixedClock(Arranque));
        await handler.Handle(new NormalizeVehicleCitiesCommand(), CancellationToken.None);

        // Act
        var segunda = await handler.Handle(new NormalizeVehicleCitiesCommand(), CancellationToken.None);

        // Assert
        Assert.Equal(0, segunda.Updated);
        Assert.Equal([desconocido.Id], segunda.Unresolved);
        Assert.Equal("Santiago de los Caballeros", alias.City);
        Assert.Equal(1, unitOfWork.SaveCount);
    }
}
