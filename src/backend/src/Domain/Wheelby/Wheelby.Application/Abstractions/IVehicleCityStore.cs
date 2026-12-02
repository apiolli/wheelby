using Wheelby.Domain.Vehicles;

namespace Wheelby.Application.Abstractions;

// RF-CAT-05: los vehículos con ciudad, para normalizarla al arrancar. Se devuelven con seguimiento:
// los cambios se guardan con IWheelbyUnitOfWork.
public interface IVehicleCityStore
{
    Task<IReadOnlyList<Vehicle>> ListWithCityAsync(CancellationToken cancellationToken = default);
}
