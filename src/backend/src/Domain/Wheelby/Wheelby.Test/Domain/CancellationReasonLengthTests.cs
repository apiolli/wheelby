using Wheelby.Domain.Reservations;
using Wheelby.Domain.Reservations.Exceptions;

namespace Wheelby.Test.Domain;

// Hallazgo H5 (Asignación 3): el motivo de cancelación tiene como máximo 500 caracteres,
// validado en el dominio. Antes, /cancel no lo validaba y PostgreSQL lo rechazaba con un 500.
public sealed class CancellationReasonLengthTests
{
    private static readonly DateTime Creada = new(2031, 6, 1, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Inicio = new(2031, 6, 10, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Fin = new(2031, 6, 12, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Ahora = new(2031, 6, 2, 10, 0, 0, DateTimeKind.Utc);

    private static Reservation Pendiente()
        => Reservation.Create(Guid.NewGuid(), Guid.NewGuid(), Inicio, Fin, 2500m, Creada);

    [Fact]
    public void RD_07_H5_cancelar_con_motivo_de_mas_de_500_es_rechazado_y_no_cambia()
    {
        // Hallazgo H5 (Asignación 3)
        // Arrange
        var reserva = Pendiente();
        var motivo = new string('y', 501);

        // Act
        var act = () => reserva.TransitionTo(ReservationStatus.Cancelled, ReservationActor.Renter, Ahora, motivo);

        // Assert
        Assert.Throws<InvalidReservationDataException>(act);
        Assert.Equal(ReservationStatus.Pending, reserva.Status);
        Assert.Null(reserva.CancellationReason);
    }

    [Fact]
    public void RD_07_cancelar_con_motivo_de_500_se_acepta()
    {
        // Borde de la corrección de H5 (Asignación 3): 500 caracteres siguen aceptándose. No es prueba de regresión: también pasa antes.
        // Arrange
        var reserva = Pendiente();
        var motivo = new string('y', 500);

        // Act
        reserva.TransitionTo(ReservationStatus.Cancelled, ReservationActor.Host, Ahora, motivo);

        // Assert
        Assert.Equal(ReservationStatus.Cancelled, reserva.Status);
        Assert.Equal(500, reserva.CancellationReason!.Length);
    }

    [Fact]
    public void RD_07_motivo_largo_sobre_una_terminal_prioriza_409()
    {
        // Borde de la corrección de H5 (Asignación 3): el largo se valida después de la máquina de estados. No es prueba de regresión: también pasa antes.
        // Arrange
        var reserva = Pendiente();
        reserva.TransitionTo(ReservationStatus.Cancelled, ReservationActor.Renter, Ahora);

        // Act
        var act = () => reserva.TransitionTo(ReservationStatus.Cancelled, ReservationActor.Renter, Ahora, new string('y', 501));

        // Assert
        Assert.Throws<InvalidReservationTransitionException>(act);
    }
}
