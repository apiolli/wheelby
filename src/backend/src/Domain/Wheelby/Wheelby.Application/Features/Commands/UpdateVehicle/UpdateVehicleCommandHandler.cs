using AccessControl.Contracts;
using MediatR;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;
using Wheelby.Application.Abstractions;
using Wheelby.Application.Common;
using Wheelby.Domain.Errors;
using Wheelby.Domain.Locations;
using Wheelby.Domain.Vehicles;

namespace Wheelby.Application.Features.UpdateVehicle;

// Solo el dueño edita. El precio nuevo no toca reservas existentes (total congelado).
internal sealed class UpdateVehicleCommandHandler(
    IVehicleRepository vehicles,
    IWheelbyUnitOfWork unitOfWork,
    ICurrentUser currentUser,
    IClock clock) : IRequestHandler<UpdateVehicleCommand, Unit>
{
    public async Task<Unit> Handle(UpdateVehicleCommand command, CancellationToken cancellationToken)
    {
        var vehicle = await VehicleOwnership.GetOwnedAsync(vehicles, currentUser, command.Id, cancellationToken);

        var plate = Vehicle.NormalizePlate(command.Plate);
        if (plate != vehicle.Plate && await vehicles.PlateExistsAsync(plate, vehicle.Id, cancellationToken))
            throw new ConflictException("Ya existe un vehículo con esa placa.", WheelbyErrorCodes.VehiclePlateTaken);

        // RF-CAT-03: se guarda el nombre oficial del municipio. El validador ya exige uno del catálogo;
        // si el handler se usa sin validador (pruebas), lo que no resuelve pasa tal cual.
        var city = DominicanMunicipalities.TryResolve(command.City, out var municipality)
            ? municipality.Name
            : command.City;

        vehicle.Update(
            command.Brand, command.Model, command.Year, command.Plate, command.PricePerDay,
            command.Type, city, command.Description, clock.UtcNow);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
