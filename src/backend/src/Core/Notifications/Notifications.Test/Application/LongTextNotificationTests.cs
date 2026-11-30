using Microsoft.Extensions.Logging.Abstractions;
using Notifications.Application.Features.PublishNotification;
using Notifications.Infrastructure.Persistence;
using Notifications.Test.TestSupport;

namespace Notifications.Test.Application;

// Hallazgo H1 (Asignación 3): el motor recorta título y mensaje a sus máximos en lugar
// de lanzar. Antes, un mensaje de más de 4000 caracteres hacía perder la notificación
// y su correo.
public sealed class LongTextNotificationTests
{
    private static readonly DateTime Ahora = new(2026, 11, 28, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001");
    private static readonly Guid SolicitudId = Guid.Parse("cccccccc-0000-0000-0000-000000000001");

    private static PublishNotificationCommandHandler Handler(NotificationsDbContext db)
        => new(
            new NotificationRepository(db),
            new QueuedEmailRepository(db),
            new NotificationPreferenceRepository(db),
            new NotificationsUnitOfWork(db),
            new FakeUserDirectory().Con(AnaId, "Ana Pérez", "ana@wheelby.dev"),
            new FixedClock(Ahora),
            NullLogger<PublishNotificationCommandHandler>.Instance);

    [Fact]
    public async Task RF_NOT_06_H1_mensaje_mas_largo_que_el_maximo_no_pierde_la_notificacion()
    {
        // Hallazgo H1 (Asignación 3)
        // Arrange
        var db = NotificationsDb.CreaContexto();
        var mensaje = new string('x', 5000);
        var comando = new PublishNotificationCommand(
            "permission.request-rejected", "Tu solicitud de permiso fue rechazada", mensaje, SolicitudId, [AnaId]);

        // Act
        var creadas = await Handler(db).Handle(comando, CancellationToken.None);

        // Assert
        Assert.Equal(1, creadas);
        var notificacion = Assert.Single(db.Notifications);
        Assert.Equal(4000, notificacion.Message.Length);
        Assert.EndsWith("…", notificacion.Message);
        var correo = Assert.Single(db.QueuedEmails);
        Assert.Equal(correo.Id, notificacion.EmailId);
        Assert.Contains(notificacion.Message, correo.Body);
    }

    [Fact]
    public async Task RF_NOT_06_H1_titulo_mas_largo_que_el_maximo_se_recorta_en_bandeja_y_correo()
    {
        // Hallazgo H1 (Asignación 3)
        // Arrange
        var db = NotificationsDb.CreaContexto();
        var titulo = new string('t', 250);
        var comando = new PublishNotificationCommand(
            "permission.request-created", titulo, "Mensaje corto.", SolicitudId, [AnaId]);

        // Act
        await Handler(db).Handle(comando, CancellationToken.None);

        // Assert
        var notificacion = Assert.Single(db.Notifications);
        Assert.Equal(200, notificacion.Title.Length);
        Assert.EndsWith("…", notificacion.Title);
        Assert.Equal(notificacion.Title, Assert.Single(db.QueuedEmails).Subject);
    }

    [Fact]
    public async Task RF_NOT_06_mensaje_de_exactamente_el_maximo_no_cambia()
    {
        // Borde de la corrección de H1 (Asignación 3): 4000 caracteres caben sin recorte. No es prueba de regresión: también pasa antes.
        // Arrange
        var db = NotificationsDb.CreaContexto();
        var mensaje = new string('x', 4000);
        var comando = new PublishNotificationCommand(
            "permission.request-rejected", "Tu solicitud de permiso fue rechazada", mensaje, SolicitudId, [AnaId]);

        // Act
        await Handler(db).Handle(comando, CancellationToken.None);

        // Assert
        Assert.Equal(mensaje, Assert.Single(db.Notifications).Message);
    }
}
