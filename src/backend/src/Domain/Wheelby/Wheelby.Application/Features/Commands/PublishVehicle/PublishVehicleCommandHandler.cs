using AccessControl.Contracts;
using MediatR;
using Permissions.Contracts;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;
using Wheelby.Domain.Errors;
using Wheelby.Domain.Locations;
using Wheelby.Application.Abstractions;
using Wheelby.Domain.Vehicles;
using Wheelby.Contracts;

namespace Wheelby.Application.Features.PublishVehicle;

internal sealed class PublishVehicleCommandHandler(
    IVehicleRepository vehicles,
    IWheelbyUnitOfWork unitOfWork,
    IPermissionChecker permissionChecker,
    ICurrentUser currentUser,
    IClock clock) : IRequestHandler<PublishVehicleCommand, Guid>
{
    public async Task<Guid> Handle(
        PublishVehicleCommand command,
        CancellationToken cancellationToken)
    {
        // F1: publicar exige el permiso wheelby.publish-vehicle, concedido por Gestión de permisos.
        var hasPermission = await permissionChecker.HasPermissionAsync(
            currentUser.Id,
            WheelbyPermissionCodes.PublishVehicle,
            cancellationToken);

        if (!hasPermission)
            throw new ForbiddenException("No tienes el permiso wheelby.publish-vehicle para publicar vehículos.", WheelbyErrorCodes.VehiclePublishNotAllowed);

        if (await vehicles.PlateExistsAsync(command.Plate, cancellationToken))
            throw new ConflictException("Ya existe un vehículo con esa placa.", WheelbyErrorCodes.VehiclePlateTaken);

        // RF-CAT-03: se guarda el nombre oficial del municipio. El validador ya exige uno del catálogo;
        // si el handler se usa sin validador (pruebas), lo que no resuelve pasa tal cual.
        var city = DominicanMunicipalities.TryResolve(command.City, out var municipality)
            ? municipality.Name
            : command.City;

        var vehicle = Vehicle.Create(
            currentUser.Id,
            command.Brand,
            command.Model,
            command.Year,
            command.Plate,
            command.PricePerDay,
            clock.UtcNow,
            command.Type ?? VehicleType.Car,
            city,
            command.Description);

        await vehicles.AddAsync(vehicle, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return vehicle.Id;
    }
}
