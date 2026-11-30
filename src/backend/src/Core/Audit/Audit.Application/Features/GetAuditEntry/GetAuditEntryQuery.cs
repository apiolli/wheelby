using Audit.Application.Abstractions;
using Audit.Application.DTOs;
using MediatR;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Audit.Application.Features.GetAuditEntry;

// GET /admin/audit/{id} (RF-AUD-07).
public sealed record GetAuditEntryQuery(Guid Id) : IQuery<AuditEntryDTO>;

internal sealed class GetAuditEntryQueryHandler(IAuditReadStore reader)
    : IRequestHandler<GetAuditEntryQuery, AuditEntryDTO>
{
    public async Task<AuditEntryDTO> Handle(GetAuditEntryQuery request, CancellationToken cancellationToken)
        => await reader.GetByIdAsync(request.Id, cancellationToken)
           ?? throw new NotFoundException("El registro de auditoría no existe.");
}
