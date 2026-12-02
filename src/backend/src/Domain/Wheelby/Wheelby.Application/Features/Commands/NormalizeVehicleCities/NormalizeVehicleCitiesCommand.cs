using MediatR;
using Shared.Application.Abstractions;
using Wheelby.Application.Abstractions;
using Wheelby.Domain.Locations;
using Wheelby.Domain.Vehicles.Exceptions;

namespace Wheelby.Application.Features.NormalizeVehicleCities;

// RF-CAT-05: lleva la ciudad de los vehículos existentes al nombre oficial del catálogo. La API lo
// ejecuta al arrancar (Program.cs), sin migración de esquema. Es idempotente: la segunda vez no
// encuentra nada que cambiar.
public sealed record NormalizeVehicleCitiesCommand : ICommand<NormalizeVehicleCitiesResult>;

// Unresolved: vehículos con una ciudad que no es un municipio; el anfitrión la elige al editarlo.
public sealed record NormalizeVehicleCitiesResult(int Updated, IReadOnlyList<Guid> Unresolved);

internal sealed class NormalizeVehicleCitiesCommandHandler(
    IVehicleCityStore store,
    IWheelbyUnitOfWork unitOfWork,
    IClock clock) : IRequestHandler<NormalizeVehicleCitiesCommand, NormalizeVehicleCitiesResult>
{
    public async Task<NormalizeVehicleCitiesResult> Handle(
        NormalizeVehicleCitiesCommand request, CancellationToken cancellationToken)
    {
        var updated = 0;
        var unresolved = new List<Guid>();

        foreach (var vehicle in await store.ListWithCityAsync(cancellationToken))
        {
            if (DominicanMunicipalities.IsCanonical(vehicle.City))
                continue;

            if (!DominicanMunicipalities.TryResolve(vehicle.City, out var municipality))
            {
                unresolved.Add(vehicle.Id);
                continue;
            }

            try
            {
                // Solo cambia la ciudad: el resto se pasa igual. Update también pone UpdatedAt.
                vehicle.Update(
                    vehicle.Brand, vehicle.Model, vehicle.Year, vehicle.Plate, vehicle.PricePerDay,
                    vehicle.Type, municipality.Name, vehicle.Description, clock.UtcNow);
                updated++;
            }
            catch (InvalidVehicleDataException)
            {
                // Un dato antiguo que el dominio actual ya no acepta: no se toca y se avisa.
                unresolved.Add(vehicle.Id);
            }
        }

        if (updated > 0)
            await unitOfWork.SaveChangesAsync(cancellationToken);

        return new NormalizeVehicleCitiesResult(updated, unresolved);
    }
}
