using Notifications.Application.Features.DeleteNotification;
using Notifications.Application.Features.DeleteReadNotifications;
using Notifications.Domain.Inbox;
using Notifications.Infrastructure.Persistence;
using Notifications.Test.TestSupport;
using SharedKernel.Exceptions;

namespace Notifications.Test.Application;

// RF-NOT-14: eliminar notificaciones leídas, una o todas. Borrado físico, solo propias y
// solo leídas. Con EF InMemory el borrado masivo toma el camino de RemoveRange.
public sealed class DeleteNotificationsHandlerTests
{
    private static readonly DateTime Creada = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Lectura = new(2026, 12, 1, 11, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000001");
    private static readonly Guid BetoId = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000002");

    private static DeleteNotificationCommandHandler HandlerUna(NotificationsDbContext db, Guid userId)
        => new(new NotificationRepository(db), new NotificationsUnitOfWork(db), new FixedCurrentUser(userId));

    private static DeleteReadNotificationsCommandHandler HandlerLeidas(NotificationsDbContext db, Guid userId)
        => new(new NotificationRepository(db), new FixedCurrentUser(userId));

    private static Notification Nueva(Guid recipientId, bool leida)
    {
        var notification = Notification.Create(recipientId, "tipo", "Título", "Mensaje", null, Creada);
        if (leida)
            notification.MarkAsRead(Lectura);
        return notification;
    }

    private static async Task<NotificationsDbContext> CreaAsync(params Notification[] notifications)
    {
        var db = NotificationsDb.CreaContexto();
        db.Notifications.AddRange(notifications);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return db;
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_una_leida_la_borra()
    {
        // Arrange
        var leida = Nueva(AnaId, leida: true);
        var db = await CreaAsync(leida);
        var handler = HandlerUna(db, AnaId);

        // Act
        await handler.Handle(new DeleteNotificationCommand(leida.Id), CancellationToken.None);

        // Assert
        Assert.Null(await db.Notifications.FindAsync(leida.Id));
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_una_no_leida_responde_409_y_no_la_borra()
    {
        // Arrange
        var noLeida = Nueva(AnaId, leida: false);
        var db = await CreaAsync(noLeida);
        var handler = HandlerUna(db, AnaId);

        // Act
        var exception = await Record.ExceptionAsync(
            () => handler.Handle(new DeleteNotificationCommand(noLeida.Id), CancellationToken.None));

        // Assert
        var conflict = Assert.IsType<ConflictException>(exception);
        Assert.Equal(409, conflict.StatusCode);
        Assert.Equal("notification.unread", conflict.Code);
        Assert.NotNull(await db.Notifications.FindAsync(noLeida.Id));
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_una_ajena_responde_404_y_no_la_borra()
    {
        // Arrange
        var deBeto = Nueva(BetoId, leida: true);
        var db = await CreaAsync(deBeto);
        var handler = HandlerUna(db, AnaId);

        // Act
        var exception = await Record.ExceptionAsync(
            () => handler.Handle(new DeleteNotificationCommand(deBeto.Id), CancellationToken.None));

        // Assert
        var notFound = Assert.IsType<NotFoundException>(exception);
        Assert.Equal("notification.not-found", notFound.Code);
        Assert.NotNull(await db.Notifications.FindAsync(deBeto.Id));
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_una_inexistente_responde_404()
    {
        // Arrange
        var db = await CreaAsync(Nueva(AnaId, leida: true));
        var handler = HandlerUna(db, AnaId);

        // Act
        var exception = await Record.ExceptionAsync(
            () => handler.Handle(new DeleteNotificationCommand(Guid.NewGuid()), CancellationToken.None));

        // Assert
        var notFound = Assert.IsType<NotFoundException>(exception);
        Assert.Equal(404, notFound.StatusCode);
        Assert.Equal("notification.not-found", notFound.Code);
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_leidas_borra_solo_las_leidas_del_usuario()
    {
        // Arrange
        var leida1 = Nueva(AnaId, leida: true);
        var leida2 = Nueva(AnaId, leida: true);
        var noLeida = Nueva(AnaId, leida: false);
        var ajena = Nueva(BetoId, leida: true);
        var db = await CreaAsync(leida1, leida2, noLeida, ajena);
        var handler = HandlerLeidas(db, AnaId);

        // Act
        var resultado = await handler.Handle(new DeleteReadNotificationsCommand(), CancellationToken.None);

        // Assert
        Assert.Equal(2, resultado.Deleted);
        db.ChangeTracker.Clear();
        var quedan = db.Notifications.Select(n => n.Id).ToHashSet();
        Assert.Equal(new HashSet<Guid> { noLeida.Id, ajena.Id }, quedan);
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_leidas_sin_ninguna_devuelve_0()
    {
        // Arrange
        var noLeida = Nueva(AnaId, leida: false);
        var db = await CreaAsync(noLeida);
        var handler = HandlerLeidas(db, AnaId);

        // Act
        var resultado = await handler.Handle(new DeleteReadNotificationsCommand(), CancellationToken.None);

        // Assert
        Assert.Equal(0, resultado.Deleted);
        Assert.NotNull(await db.Notifications.FindAsync(noLeida.Id));
    }

    [Fact]
    public async Task RF_NOT_14_eliminar_no_toca_el_correo_encolado()
    {
        // Arrange
        var correo = Emails.Pendiente("ana@example.com", Creada);
        var leida = Nueva(AnaId, leida: true);
        leida.AttachEmail(correo.Id);
        var db = NotificationsDb.CreaContexto();
        db.QueuedEmails.Add(correo);
        db.Notifications.Add(leida);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var handler = HandlerUna(db, AnaId);

        // Act
        await handler.Handle(new DeleteNotificationCommand(leida.Id), CancellationToken.None);

        // Assert
        db.ChangeTracker.Clear();
        Assert.Null(await db.Notifications.FindAsync(leida.Id));
        Assert.NotNull(await db.QueuedEmails.FindAsync(correo.Id));
    }
}
