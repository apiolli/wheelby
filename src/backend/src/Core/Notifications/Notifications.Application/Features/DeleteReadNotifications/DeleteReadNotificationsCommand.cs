using AccessControl.Contracts;
using MediatR;
using Notifications.Application.Abstractions;
using Shared.Application.Abstractions;

namespace Notifications.Application.Features.DeleteReadNotifications;

// DELETE /notifications/read (RF-NOT-14).
public sealed record DeleteReadNotificationsCommand : ICommand<DeleteReadNotificationsResult>;

public sealed record DeleteReadNotificationsResult(int Deleted);

internal sealed class DeleteReadNotificationsCommandHandler(
    INotificationRepository notifications,
    ICurrentUser currentUser) : IRequestHandler<DeleteReadNotificationsCommand, DeleteReadNotificationsResult>
{
    // Solo las leídas del usuario de la sesión; las no leídas y las de otros no se tocan.
    public async Task<DeleteReadNotificationsResult> Handle(
        DeleteReadNotificationsCommand request, CancellationToken cancellationToken)
        => new(await notifications.DeleteReadForRecipientAsync(currentUser.Id, cancellationToken));
}
