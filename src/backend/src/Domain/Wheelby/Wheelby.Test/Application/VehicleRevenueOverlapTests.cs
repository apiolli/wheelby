using Wheelby.Application.Features.VehicleRevenueReport;
using Wheelby.Domain.Reservations;
using Wheelby.Domain.Vehicles;
using Wheelby.Infrastructure.Persistence;
using Wheelby.Test.TestSupport;

// Hallazgo H3 (Asignación 3): el reporte de ingresos reparte cada reserva entre los
// períodos por la parte que se solapa con [from, to). Antes, toda la reserva caía en
// el mes de su StartDate y el mes siguiente quedaba en 0.
public class VehicleRevenueOverlapTests
{
    private static readonly DateTime Publicado = new(2029, 12, 1, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Ana = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001");
    private static readonly Guid Beto = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000003");

    private static Reservation Confirmada(Vehicle v, DateTime inicio, DateTime fin)
    {
        var r = Reservation.Create(v.Id, Beto, inicio, fin, v.PricePerDay, Publicado);
        r.TransitionTo(ReservationStatus.Confirmed, ReservationActor.Host, Publicado);
        return r;
    }

    private static async Task<VehicleRevenueReportQueryHandler> HandlerAsync(Vehicle v, params Reservation[] reservas)
    {
        var db = WheelbyDb.CreaContexto();
        db.Vehicles.Add(v);
        db.Reservations.AddRange(reservas);
        await db.SaveChangesAsync();
        return new(new VehicleRevenueReportStore(db), new MutableCurrentUser(Ana, AccessControlRoles.Standard));
    }

    private static Vehicle Corolla() => Vehicle.Create(Ana, "Toyota", "Corolla", 2020, "ABC-123", 2500m, Publicado);

    [Fact]
    public async Task RF_REP_02_H3_reserva_que_cruza_meses_reparte_dias_y_monto_por_solape()
    {
        // Hallazgo H3 (Asignación 3)
        // Arrange: 30/03 10:00Z → 04/04 10:00Z, 5 días a 2500 = 12500. Marzo 38 h, abril 82 h.
        var corolla = Corolla();
        var handler = await HandlerAsync(corolla, Confirmada(corolla,
            new DateTime(2030, 3, 30, 10, 0, 0, DateTimeKind.Utc), new DateTime(2030, 4, 4, 10, 0, 0, DateTimeKind.Utc)));

        // Act
        var abril = await handler.Handle(new VehicleRevenueReportQuery("2030-04-01", "2030-05-01"), CancellationToken.None);
        var marzo = await handler.Handle(new VehicleRevenueReportQuery("2030-03-01", "2030-04-01"), CancellationToken.None);

        // Assert
        var filaAbril = Assert.Single(abril.Rows);
        Assert.Equal(1, filaAbril.Reservations);
        Assert.Equal(3.42m, filaAbril.Days);
        Assert.Equal(8541.67m, filaAbril.TotalAmount);
        var filaMarzo = Assert.Single(marzo.Rows);
        Assert.Equal(1, filaMarzo.Reservations);
        Assert.Equal(1.58m, filaMarzo.Days);
        Assert.Equal(3958.33m, filaMarzo.TotalAmount);
    }

    [Fact]
    public async Task RF_REP_05_H3_reserva_que_empieza_antes_del_rango_se_incluye_por_su_parte()
    {
        // Hallazgo H3 (Asignación 3)
        // Arrange: 28/02 00:00Z → 03/03 00:00Z, 3 días a 2500 = 7500. En marzo caen 2 días.
        var corolla = Corolla();
        var handler = await HandlerAsync(corolla, Confirmada(corolla,
            new DateTime(2030, 2, 28, 0, 0, 0, DateTimeKind.Utc), new DateTime(2030, 3, 3, 0, 0, 0, DateTimeKind.Utc)));

        // Act
        var marzo = await handler.Handle(new VehicleRevenueReportQuery("2030-03-01", "2030-04-01"), CancellationToken.None);

        // Assert
        var fila = Assert.Single(marzo.Rows);
        Assert.Equal(1, fila.Reservations);
        Assert.Equal(2, fila.Days);
        Assert.Equal(5000m, fila.TotalAmount);
        Assert.Equal(5000m, fila.AverageAmount);
        Assert.Equal(new VehicleRevenueTotals(1, 2, 5000m), marzo.Totals);
    }

    [Fact]
    public async Task RF_REP_05_reserva_que_termina_justo_en_from_no_se_incluye()
    {
        // Borde de la corrección de H3 (Asignación 3): EndDate == from no se solapa. No es prueba de regresión: también pasa antes.
        // Arrange: 27/02 00:00Z → 01/03 00:00Z.
        var corolla = Corolla();
        var handler = await HandlerAsync(corolla, Confirmada(corolla,
            new DateTime(2030, 2, 27, 0, 0, 0, DateTimeKind.Utc), new DateTime(2030, 3, 1, 0, 0, 0, DateTimeKind.Utc)));

        // Act
        var marzo = await handler.Handle(new VehicleRevenueReportQuery("2030-03-01", "2030-04-01"), CancellationToken.None);

        // Assert
        Assert.Empty(marzo.Rows);
        Assert.Equal(new VehicleRevenueTotals(0, 0, 0m), marzo.Totals);
    }
}
