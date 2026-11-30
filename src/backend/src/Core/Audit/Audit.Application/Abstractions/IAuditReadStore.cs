using Audit.Application.Common;
using Audit.Application.DTOs;

namespace Audit.Application.Abstractions;

// Filtros ya validados. El rango es [FromUtc, ToUtcExclusive): el último día entra completo.
public sealed record AuditFilter(
    Guid? ActorId,
    string? EntityType,
    string? EntityId,
    string? Action,
    DateTime? FromUtc,
    DateTime? ToUtcExclusive);

// Solo lectura (RF-AUD-06): no hay métodos de edición ni de borrado.
public interface IAuditReadStore
{
    Task<PagedResult<AuditEntryDTO>> ListAsync(
        AuditFilter filter, int page, int pageSize, CancellationToken cancellationToken);

    Task<AuditEntryDTO?> GetByIdAsync(Guid id, CancellationToken cancellationToken);
}
