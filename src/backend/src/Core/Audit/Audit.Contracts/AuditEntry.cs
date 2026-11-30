using System.Text.Json;

namespace Audit.Contracts;

// RF-AUD-01 y RF-AUD-06: un registro del historial. Inmutable: sin setters públicos
// ni métodos que lo modifiquen. Solo se crea con Create, que valida todos los campos.
// Vive en Contracts (y no en un Audit.Domain) porque cada módulo la agrega a su propio
// DbContext, y los módulos solo pueden depender de Audit.Contracts (RD-03).
public sealed class AuditEntry
{
    public const int ActionMaxLength = 100;
    public const int EntityTypeMaxLength = 50;
    public const int EntityIdMaxLength = 100;
    public const int ActorEmailMaxLength = 320;
    public const int ActorRoleMaxLength = 50;

    // RF-AUD-05: claves que nunca pueden aparecer en los valores, sin distinguir mayúsculas.
    private static readonly string[] ForbiddenKeys =
    [
        "password", "passwordHash", "newPassword", "currentPassword",
        "code", "token", "tokenHash", "hash", "secret",
    ];

    public Guid Id { get; private init; }
    public DateTime OccurredAt { get; private init; }
    public Guid ActorId { get; private init; }
    public string ActorEmail { get; private init; } = default!;
    public string ActorRole { get; private init; } = default!;
    public string Action { get; private init; } = default!;
    public string EntityType { get; private init; } = default!;
    public string EntityId { get; private init; } = default!;
    public string OldValues { get; private init; } = default!;
    public string NewValues { get; private init; } = default!;

    // Para EF.
    private AuditEntry() { }

    public static AuditEntry Create(
        DateTime occurredAt,
        Guid actorId,
        string? actorEmail,
        string? actorRole,
        string? action,
        string? entityType,
        string? entityId,
        string? oldValues,
        string? newValues)
    {
        if (occurredAt == default)
            throw new InvalidAuditEntryException("La fecha del registro es obligatoria.");
        if (occurredAt.Kind != DateTimeKind.Utc)
            throw new InvalidAuditEntryException("La fecha del registro debe estar en UTC.");

        var role = Required(actorRole, ActorRoleMaxLength, "El rol del actor");

        // El único actor sin Id es el sistema (AuditActor.System).
        if (actorId == Guid.Empty && role != AuditActor.SystemRole)
            throw new InvalidAuditEntryException("El actor es obligatorio.");

        return new AuditEntry
        {
            Id = Guid.NewGuid(),
            OccurredAt = occurredAt,
            ActorId = actorId,
            ActorEmail = Required(actorEmail, ActorEmailMaxLength, "El correo del actor"),
            ActorRole = role,
            Action = Required(action, ActionMaxLength, "La acción"),
            EntityType = Required(entityType, EntityTypeMaxLength, "El tipo de entidad"),
            EntityId = Required(entityId, EntityIdMaxLength, "El id de la entidad"),
            OldValues = ValidJsonObject(oldValues, "El valor anterior"),
            NewValues = ValidJsonObject(newValues, "El valor nuevo"),
        };
    }

    private static string Required(string? value, int maxLength, string field)
    {
        var clean = value?.Trim();
        if (string.IsNullOrEmpty(clean))
            throw new InvalidAuditEntryException($"{field} es obligatorio.");
        if (clean.Length > maxLength)
            throw new InvalidAuditEntryException($"{field} no puede exceder los {maxLength} caracteres.");
        return clean;
    }

    // Objeto JSON válido (nunca null, arreglo ni escalar) y sin claves prohibidas a ningún nivel.
    private static string ValidJsonObject(string? json, string field)
    {
        if (string.IsNullOrWhiteSpace(json))
            throw new InvalidAuditEntryException($"{field} es obligatorio.");

        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(json);
        }
        catch (JsonException)
        {
            throw new InvalidAuditEntryException($"{field} no es un JSON válido.");
        }

        using (document)
        {
            if (document.RootElement.ValueKind != JsonValueKind.Object)
                throw new InvalidAuditEntryException($"{field} debe ser un objeto JSON.");

            if (FindForbiddenKey(document.RootElement) is { } key)
                throw new InvalidAuditEntryException($"{field} contiene una clave prohibida: {key}.");
        }

        return json;
    }

    private static string? FindForbiddenKey(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var property in element.EnumerateObject())
                {
                    if (ForbiddenKeys.Contains(property.Name, StringComparer.OrdinalIgnoreCase))
                        return property.Name;
                    if (FindForbiddenKey(property.Value) is { } nested)
                        return nested;
                }
                return null;
            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                    if (FindForbiddenKey(item) is { } nested)
                        return nested;
                return null;
            default:
                return null;
        }
    }
}
