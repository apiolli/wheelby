using Microsoft.EntityFrameworkCore;
using Wheelby.Application.Abstractions;
using Wheelby.Domain.Reservations;

namespace Wheelby.Infrastructure.Persistence;

// RF-REP-03 (CA-REP-03.2): join, GroupBy, Count y Sum traducidos a SQL por EF.
// A memoria solo llega una fila por vehículo, nunca las reservas.
//
// Hallazgo H3 (Asignación 3): cada reserva cuenta por la parte que se solapa con
// [startUtc, endUtc), no por su fecha de inicio. Para cada reserva:
//   solape   = min(EndDate, endUtc) − max(StartDate, startUtc)
//   duración = EndDate − StartDate
// y por vehículo se suman el solape (en segundos) y TotalAmount × solape / duración.
// El min y el max se traducen a CASE, y .TotalSeconds a date_part('epoch', …).
// Segundos y no milisegundos: EF castea el valor a numeric(14,2), el tipo de TotalAmount,
// y en segundos cabe cualquier duración sin desbordar.
internal sealed class VehicleRevenueReportStore(WheelbyDbContext db) : IVehicleRevenueReportStore
{
    private const double SecondsPerDay = 24 * 60 * 60;

    // Pending y Cancelled no generan ingreso. Arreglo, no IReadOnlySet (AGENTS.md §8).
    private static readonly ReservationStatus[] RevenueStatuses =
        [ReservationStatus.Confirmed, ReservationStatus.InProgress, ReservationStatus.Completed];

    public async Task<IReadOnlyList<VehicleRevenueGroup>> SumByVehicleAsync(
        DateTime startUtc, DateTime endUtc, Guid? ownerId, CancellationToken cancellationToken)
    {
        var statuses = RevenueStatuses;

        var query =
            from r in db.Reservations.AsNoTracking()
            join v in db.Vehicles.AsNoTracking() on r.VehicleId equals v.Id
            where statuses.Contains(r.Status) && r.StartDate < endUtc && r.EndDate > startUtc
            select new
            {
                r.VehicleId,
                v.OwnerId,
                v.Brand,
                v.Model,
                v.Plate,
                r.TotalAmount,
                OverlapSeconds = ((r.EndDate < endUtc ? r.EndDate : endUtc)
                             - (r.StartDate > startUtc ? r.StartDate : startUtc)).TotalSeconds,
                DurationSeconds = (r.EndDate - r.StartDate).TotalSeconds,
            };

        if (ownerId is not null)
            query = query.Where(x => x.OwnerId == ownerId);

        var groups = await query
            .GroupBy(x => new { x.VehicleId, x.Brand, x.Model, x.Plate })
            .Select(g => new
            {
                g.Key.VehicleId,
                g.Key.Brand,
                g.Key.Model,
                g.Key.Plate,
                Reservations = g.Count(),
                OverlapSeconds = g.Sum(x => x.OverlapSeconds),
                TotalAmount = g.Sum(x => x.TotalAmount * (decimal)x.OverlapSeconds / (decimal)x.DurationSeconds),
            })
            .ToListAsync(cancellationToken);

        // Solo convierte las unidades de cada grupo ya agregado; el redondeo a 2 lo hace el handler.
        return groups
            .Select(g => new VehicleRevenueGroup(
                g.VehicleId, g.Brand, g.Model, g.Plate, g.Reservations,
                (decimal)(g.OverlapSeconds / SecondsPerDay), g.TotalAmount))
            .ToList();
    }
}
