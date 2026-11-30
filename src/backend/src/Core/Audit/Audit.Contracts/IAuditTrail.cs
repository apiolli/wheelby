namespace Audit.Contracts;

// Agrega la fila al DbContext del módulo que cambia. No guarda: la guarda el mismo
// SaveChanges del cambio, así que se guardan los dos o ninguno.
// Sin métodos de edición ni de borrado (RF-AUD-06).
public interface IAuditTrail
{
    void Record(AuditRecord record);
}
