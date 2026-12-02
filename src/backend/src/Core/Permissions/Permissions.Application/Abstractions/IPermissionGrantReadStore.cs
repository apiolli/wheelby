namespace Permissions.Application.Abstractions;

// RF-VER-04: lectura de las concesiones de un usuario (GET /permissions/mine).
public interface IPermissionGrantReadStore
{
    Task<IReadOnlyList<string>> ListCodesAsync(Guid userId, CancellationToken cancellationToken);
}
