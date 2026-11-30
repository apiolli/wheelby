using Audit.Contracts;

namespace Documents.Test.TestSupport;

// Doble del historial para las pruebas con repositorios falsos: solo guarda lo que se pidió registrar.
public sealed class RecordingAuditTrail : IAuditTrail
{
    public List<AuditRecord> Records { get; } = new();

    public void Record(AuditRecord record) => Records.Add(record);
}
