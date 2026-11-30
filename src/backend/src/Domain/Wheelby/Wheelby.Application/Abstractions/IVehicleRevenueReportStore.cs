namespace Wheelby.Application.Abstractions;

// RF-REP-02 y 03: la agregación la hace PostgreSQL (GROUP BY con COUNT y SUM).
public interface IVehicleRevenueReportStore
{
    // Reservas Confirmed, InProgress o Completed que se solapan con [startUtc, endUtc),
    // agrupadas por vehículo. ownerId null = toda la plataforma; con valor = sus vehículos.
    // Hallazgo H3 (Asignación 3): Days y TotalAmount son la parte proporcional al solape
    // de cada reserva con el rango, sin redondear.
    Task<IReadOnlyList<VehicleRevenueGroup>> SumByVehicleAsync(
        DateTime startUtc, DateTime endUtc, Guid? ownerId, CancellationToken cancellationToken);
}

public sealed record VehicleRevenueGroup(
    Guid VehicleId, string Brand, string Model, string Plate, int Reservations, decimal Days, decimal TotalAmount);
