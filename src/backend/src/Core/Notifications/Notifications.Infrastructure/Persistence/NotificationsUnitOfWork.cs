using Microsoft.EntityFrameworkCore;
using Notifications.Application.Abstractions;
using Npgsql;
using SharedKernel.Exceptions;

namespace Notifications.Infrastructure.Persistence;

// Un SaveChanges de EF es una sola transacción: lo que se agregó al DbContext
// (notificaciones y correos) se guarda junto o no se guarda.
internal sealed class NotificationsUnitOfWork(NotificationsDbContext db) : INotificationsUnitOfWork
{
    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            // Hallazgo H2 (Asignación 3): dos inserciones simultáneas con la misma clave
            // (por ejemplo la preferencia de un usuario). Como en Permissions y Wheelby,
            // se traduce a 409 en lugar de llegar como 500. Se limpia el ChangeTracker
            // para que un reintento no vuelva a insertar lo mismo.
            db.ChangeTracker.Clear();
            throw new ConflictException("Ya existe un registro con esos datos. Vuelve a intentarlo.");
        }
    }

    private static bool IsUniqueViolation(DbUpdateException exception)
        => exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };
}
