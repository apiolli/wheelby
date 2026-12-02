using Microsoft.EntityFrameworkCore;
using Notifications.Application.Abstractions;
using Notifications.Domain.Inbox;

namespace Notifications.Infrastructure.Persistence;

internal sealed class NotificationRepository(NotificationsDbContext db) : INotificationRepository
{
    public async Task AddAsync(Notification notification, CancellationToken cancellationToken)
        => await db.Notifications.AddAsync(notification, cancellationToken);

    public Task<Notification?> GetForRecipientAsync(Guid id, Guid recipientId, CancellationToken cancellationToken)
        => db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.RecipientId == recipientId, cancellationToken);

    public void Remove(Notification notification) => db.Notifications.Remove(notification);

    public async Task<int> DeleteReadForRecipientAsync(Guid recipientId, CancellationToken cancellationToken)
    {
        // En PostgreSQL es un solo DELETE, sin cargar las filas. ExecuteDeleteAsync no existe en
        // EF InMemory (lanza una excepción), así que las pruebas (RD-12) toman el otro camino:
        // cargar las filas y borrarlas con RemoveRange. IsRelational() distingue los dos
        // proveedores sin que Infrastructure dependa del paquete de InMemory.
        var read = db.Notifications.Where(n => n.RecipientId == recipientId && n.ReadAt != null);

        if (db.Database.IsRelational())
            return await read.ExecuteDeleteAsync(cancellationToken);

        var rows = await read.ToListAsync(cancellationToken);
        db.Notifications.RemoveRange(rows);
        await db.SaveChangesAsync(cancellationToken);
        return rows.Count;
    }
}
