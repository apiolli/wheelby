namespace Audit.Contracts;

// Lo que un módulo pide registrar. Los valores son objetos que se serializan a JSON (camelCase).
// OccurredAt es el mismo utcNow del cambio (RD-11), no una segunda lectura del reloj.
public sealed record AuditRecord(
    string Action,
    string EntityType,
    string EntityId,
    AuditActor Actor,
    object OldValues,
    object NewValues,
    DateTime OccurredAt);
