using AccessControl.Contracts;
using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Application.DTOs;
using Shared.Application.Abstractions;

namespace Permissions.Application.Features.ListMyPermissions;

// RF-VER-04: GET /permissions/mine. Solo los del usuario de la sesión; ninguna ruta recibe un userId.
public sealed record ListMyPermissionsQuery : IQuery<MyPermissionsDTO>;

internal sealed class ListMyPermissionsQueryHandler(IPermissionGrantReadStore grants, ICurrentUser currentUser)
    : IRequestHandler<ListMyPermissionsQuery, MyPermissionsDTO>
{
    public async Task<MyPermissionsDTO> Handle(ListMyPermissionsQuery query, CancellationToken cancellationToken)
        => new(await grants.ListCodesAsync(currentUser.Id, cancellationToken));
}
