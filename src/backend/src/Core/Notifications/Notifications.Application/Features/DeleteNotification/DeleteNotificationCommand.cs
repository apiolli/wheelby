using AccessControl.Contracts;
using MediatR;
using Notifications.Application.Abstractions;
using Notifications.Application.Common;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Notifications.Application.Features.DeleteNotification;

// DELETE /notifications/{id} (RF-NOT-14).
public sealed record DeleteNotificationCommand(Guid Id) : ICommand;

internal sealed class DeleteNotificationCommandHandler(
    INotificationRepository notifications,
    INotificationsUnitOfWork unitOfWork,
    ICurrentUser currentUser) : IRequestHandler<DeleteNotificationCommand, Unit>
{
    public async Task<Unit> Handle(DeleteNotificationCommand request, CancellationToken cancellationToken)
    {
        // CA-NOT-05.2: la de otro usuario responde lo mismo que una que no existe (404).
        var notification = await notifications.GetForRecipientAsync(request.Id, currentUser.Id, cancellationToken)
            ?? throw new NotFoundException("La notificación no existe.", NotificationErrorCodes.NotificationNotFound);

        // Solo las leídas: así nadie pierde un aviso que no vio.
        if (!notification.IsRead)
            throw new ConflictException(
                "Solo se pueden eliminar notificaciones leídas.", NotificationErrorCodes.NotificationUnread);

        // Borrado físico. El correo encolado (EmailId) no se toca: no hay clave foránea hacia
        // QueuedEmails (NotificationConfiguration).
        notifications.Remove(notification);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Unit.Value;
    }
}
