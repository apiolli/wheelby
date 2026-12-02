using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Application.DTOs;
using Shared.Application.Abstractions;

namespace Permissions.Application.Features.GetPermissionCatalog;

// RF-VER-04: GET /permissions/catalog. Los permisos que se pueden pedir y lo que exige cada uno.
public sealed record GetPermissionCatalogQuery : IQuery<IReadOnlyList<PermissionDefinitionDTO>>;

internal sealed class GetPermissionCatalogQueryHandler(IPermissionCatalog catalog)
    : IRequestHandler<GetPermissionCatalogQuery, IReadOnlyList<PermissionDefinitionDTO>>
{
    public Task<IReadOnlyList<PermissionDefinitionDTO>> Handle(
        GetPermissionCatalogQuery query, CancellationToken cancellationToken)
    {
        IReadOnlyList<PermissionDefinitionDTO> result = catalog.All
            .Select(d => new PermissionDefinitionDTO(
                d.Code,
                d.DisplayName,
                d.Description,
                d.PrerequisiteCodes,
                d.RequiredAttachments
                    .Select(a => new PermissionAttachmentRequirementDTO(a.Key, a.Label, a.AllowedContentTypes))
                    .ToList(),
                d.TermsVersion))
            .ToList();
        return Task.FromResult(result);
    }
}
