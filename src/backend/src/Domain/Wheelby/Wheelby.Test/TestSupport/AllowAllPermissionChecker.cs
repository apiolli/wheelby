using Permissions.Contracts;

namespace Wheelby.Test.TestSupport;

// Doble de IPermissionChecker que concede todo. Lo usan las pruebas previas a T4 que construyen
// RequestReservationCommandHandler: para ellas la cuenta está verificada.
public sealed class AllowAllPermissionChecker : IPermissionChecker
{
    public Task<bool> HasPermissionAsync(Guid userId, string permissionCode, CancellationToken cancellationToken = default)
        => Task.FromResult(true);
}
