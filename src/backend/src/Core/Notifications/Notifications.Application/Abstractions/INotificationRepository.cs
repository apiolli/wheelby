using Notifications.Domain.Inbox;

namespace Notifications.Application.Abstractions;

public interface INotificationRepository
{
    Task AddAsync(Notification notification, CancellationToken cancellationToken);

    // Busca por id y por destinatario a la vez: la de otro usuario se ve igual que una que no existe.
    Task<Notification?> GetForRecipientAsync(Guid id, Guid recipientId, CancellationToken cancellationToken);

    // RF-NOT-14: borrado físico; se confirma con el SaveChanges de la unidad de trabajo.
    void Remove(Notification notification);

    // RF-NOT-14: borra las leídas del destinatario y devuelve cuántas borró. Se ejecuta en el
    // acto, sin esperar a la unidad de trabajo.
    Task<int> DeleteReadForRecipientAsync(Guid recipientId, CancellationToken cancellationToken);
}
