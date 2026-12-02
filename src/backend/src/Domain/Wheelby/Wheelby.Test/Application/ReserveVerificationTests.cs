using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Permissions.Contracts;
using SharedKernel.Exceptions;
using Wheelby.Application.Features.RequestReservation;
using Wheelby.Domain.Vehicles;
using Wheelby.Infrastructure;
using Wheelby.Test.TestSupport;

namespace Wheelby.Test.Application;

// RF-VER-05: reservar exige la cuenta verificada (wheelby.reserve-vehicle), y las definiciones de
// Wheelby declaran sus requisitos (RF-ANF-01).
public sealed class ReserveVerificationTests
{
    private static readonly DateTime Ahora = new(2026, 12, 2, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Inicio = new(2026, 12, 10, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Fin = new(2026, 12, 12, 10, 0, 0, DateTimeKind.Utc);

    private sealed class Escenario
    {
        public InMemoryVehicleRepository Vehicles { get; } = new();
        public InMemoryReservationRepository Reservations { get; } = new();
        public WheelbyRecordingUnitOfWork UnitOfWork { get; } = new();
        public FakePermissionChecker Permisos { get; } = new();
        public MutableCurrentUser Inquilino { get; } = new(Guid.NewGuid(), "Standard");

        public RequestReservationCommandHandler Handler()
            => new(Vehicles, Reservations, UnitOfWork, Inquilino, new FixedClock(Ahora), Permisos);

        public async Task<Vehicle> VehiculoAjenoAsync()
        {
            var vehiculo = Vehicle.Create(Guid.NewGuid(), "Honda", "Fit", 2021, "VER-001", 1500m, Ahora);
            await Vehicles.AddAsync(vehiculo);
            return vehiculo;
        }
    }

    [Fact]
    public async Task RF_VER_05_reservar_sin_verificacion_responde_403_account_not_verified()
    {
        // Arrange
        var e = new Escenario();
        var vehiculo = await e.VehiculoAjenoAsync();

        // Act
        var ex = await Record.ExceptionAsync(() =>
            e.Handler().Handle(new RequestReservationCommand(vehiculo.Id, Inicio, Fin), CancellationToken.None));

        // Assert
        var forbidden = Assert.IsType<ForbiddenException>(ex);
        Assert.Equal("reservation.account-not-verified", forbidden.Code);
        Assert.Equal("Verifica tu cuenta para reservar.", forbidden.Message);
        Assert.Empty(e.Reservations.Reservations);
        Assert.Equal(0, e.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task RF_VER_05_reservar_verificado_crea_la_reserva()
    {
        // Arrange
        var e = new Escenario();
        var vehiculo = await e.VehiculoAjenoAsync();
        e.Permisos.Grant(e.Inquilino.Id, "wheelby.reserve-vehicle");

        // Act
        var id = await e.Handler().Handle(new RequestReservationCommand(vehiculo.Id, Inicio, Fin), CancellationToken.None);

        // Assert
        var reserva = Assert.Single(e.Reservations.Reservations);
        Assert.Equal(id, reserva.Id);
        Assert.Equal(e.Inquilino.Id, reserva.RenterId);
        Assert.Equal(1, e.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task RF_VER_05_reserva_de_vehiculo_inexistente_sigue_respondiendo_404()
    {
        // Arrange: sin verificar y con un vehículo que no existe; el 404 va primero.
        var e = new Escenario();

        // Act
        var ex = await Record.ExceptionAsync(() =>
            e.Handler().Handle(new RequestReservationCommand(Guid.NewGuid(), Inicio, Fin), CancellationToken.None));

        // Assert
        var notFound = Assert.IsType<NotFoundException>(ex);
        Assert.Equal("vehicle.not-found", notFound.Code);
    }

    [Fact]
    public void RF_VER_05_definiciones_registradas_con_sus_requisitos()
    {
        // Arrange
        var configuracion = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Postgres"] = "Host=localhost;Database=no-se-usa;Username=x;Password=x",
            })
            .Build();
        var servicios = new ServiceCollection().AddLogging();
        servicios.AddWheelby(configuracion);

        // Act
        var definiciones = servicios.BuildServiceProvider()
            .GetServices<IPermissionDefinition>()
            .ToDictionary(d => d.Code);

        // Assert
        var verificacion = definiciones["wheelby.reserve-vehicle"];
        Assert.Equal("Verificación de cuenta", verificacion.DisplayName);
        Assert.Equal(["identity-card", "driver-license"], verificacion.RequiredAttachments.Select(a => a.Key));
        Assert.Empty(verificacion.PrerequisiteCodes);
        Assert.Null(verificacion.TermsVersion);

        var anfitrion = definiciones["wheelby.publish-vehicle"];
        Assert.Equal("Anfitrión", anfitrion.DisplayName);
        Assert.Equal(["wheelby.reserve-vehicle"], anfitrion.PrerequisiteCodes);
        Assert.Equal(["vehicle-registration"], anfitrion.RequiredAttachments.Select(a => a.Key));
        Assert.Equal("anfitrion-2026-12", anfitrion.TermsVersion);
        Assert.All(verificacion.RequiredAttachments.Concat(anfitrion.RequiredAttachments),
            a => Assert.Equal(["application/pdf", "image/jpeg", "image/png"], a.AllowedContentTypes));
    }
}
