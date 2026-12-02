using Documents.Contracts;
using MediatR;
using Permissions.Application.Abstractions;
using Permissions.Application.DTOs;
using Shared.Application.Abstractions;

namespace Permissions.Application.Features.DescribePermissionRequests;

// RF-VER-03: completa una página de solicitudes con el nombre visible del permiso, los adjuntos
// (etiqueta de la definición y archivo de Documents) y los términos. La usan
// GET /permissions/requests/mine y GET /admin/permissions/requests.
public sealed record DescribePermissionRequestsQuery(IReadOnlyList<PermissionRequestSummaryDTO> Requests)
    : IQuery<IReadOnlyList<PermissionRequestDTO>>;

internal sealed class DescribePermissionRequestsQueryHandler(
    IPermissionRequestExtrasStore extras,
    IPermissionCatalog catalog,
    IDocumentAccess documents) : IRequestHandler<DescribePermissionRequestsQuery, IReadOnlyList<PermissionRequestDTO>>
{
    public async Task<IReadOnlyList<PermissionRequestDTO>> Handle(
        DescribePermissionRequestsQuery query, CancellationToken cancellationToken)
    {
        var byId = await extras.GetAsync(query.Requests.Select(r => r.Id).ToArray(), cancellationToken);
        var result = new List<PermissionRequestDTO>(query.Requests.Count);

        foreach (var r in query.Requests)
        {
            var definition = catalog.Find(r.PermissionCode);
            var extra = byId.GetValueOrDefault(r.Id);
            var attachments = new List<PermissionRequestAttachmentDTO>();

            foreach (var a in extra?.Attachments ?? [])
            {
                var label = definition?.RequiredAttachments.FirstOrDefault(x => x.Key == a.Key)?.Label ?? a.Key;
                var info = await documents.GetInfoAsync(a.DocumentId, cancellationToken);
                attachments.Add(new PermissionRequestAttachmentDTO(
                    a.Key, label, a.DocumentId, info?.FileName, info?.ContentType, Missing: info is null));
            }

            result.Add(new PermissionRequestDTO(
                r.Id, r.RequesterId, r.PermissionCode, definition?.DisplayName ?? r.PermissionCode,
                r.Status, r.ApproverId, r.CreatedAt, r.ResolvedAt, r.RejectionReason,
                attachments, extra?.TermsVersion, extra?.TermsAcceptedAt));
        }

        return result;
    }
}
