namespace Audit.Contracts;

// No es AppException a propósito: un registro inválido es un error de programación.
// GlobalExceptionHandler lo traduce a 500 sin detalles, y la operación no se guarda.
public sealed class InvalidAuditEntryException(string message) : InvalidOperationException(message);
