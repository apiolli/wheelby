using Audit.Contracts;

namespace Permissions.Test.Support;

// Doble del historial para las pruebas con repositorios falsos: solo guarda lo que se pidió registrar.
public sealed class RecordingAuditTrail : IAuditTrail
{
    public List<AuditRecord> Records { get; } = new();

    public void Record(AuditRecord record) => Records.Add(record);
}
