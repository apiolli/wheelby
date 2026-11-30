using System.Text.Json;

namespace Audit.Application.DTOs;

// Los valores viajan como objetos JSON (JsonElement), no como texto escapado.
public sealed record AuditEntryDTO(
    Guid Id,
    DateTime OccurredAt,
    Guid ActorId,
    string ActorEmail,
    string ActorRole,
    string Action,
    string EntityType,
    string EntityId,
    JsonElement OldValues,
    JsonElement NewValues);
