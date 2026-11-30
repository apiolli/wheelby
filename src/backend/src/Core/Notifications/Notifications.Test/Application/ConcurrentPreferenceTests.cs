using Notifications.Application.Abstractions;
using Notifications.Application.Features.Preferences;
using Notifications.Domain.Inbox;
using Notifications.Test.TestSupport;
using SharedKernel.Exceptions;

namespace Notifications.Test.Application;

// Hallazgo H2 (Asignación 3): dos PUT /notifications/preferences simultáneos de un usuario
// sin fila leían null los dos e insertaban los dos; el segundo llegaba como 500.
// La unidad de trabajo traduce 23505 a ConflictException (eso se verifica a mano contra
// PostgreSQL) y el handler relee y actualiza. Aquí se simula la carrera con dobles.
public sealed class ConcurrentPreferenceTests
{
    private static readonly DateTime Ahora = new(2026, 11, 28, 10, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Antes = new(2026, 11, 28, 9, 59, 0, DateTimeKind.Utc);
    private static readonly Guid NuevoId = Guid.Parse("dddddddd-0000-0000-0000-000000000001");

    // Primera lectura: null (aún no existe). Siguientes: la fila que insertó la otra petición.
    private sealed class RacingPreferenceRepository(NotificationPreference insertedByOther) : INotificationPreferenceRepository
    {
        public int Reads { get; private set; }
        public int Adds { get; private set; }

        public Task<NotificationPreference?> GetAsync(Guid userId, CancellationToken cancellationToken)
        {
            Reads++;
            return Task.FromResult(Reads == 1 ? null : insertedByOther);
        }

        public Task AddAsync(NotificationPreference preference, CancellationToken cancellationToken)
        {
            Adds++;
            return Task.CompletedTask;
        }

        public Task<IReadOnlySet<Guid>> ListEmailDisabledAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken)
            => Task.FromResult<IReadOnlySet<Guid>>(new HashSet<Guid>());
    }

    // Los primeros N guardados fallan como la clave primaria duplicada traducida.
    private sealed class ConflictingUnitOfWork(int failures) : INotificationsUnitOfWork
    {
        public int Calls { get; private set; }

        public Task SaveChangesAsync(CancellationToken cancellationToken)
        {
            Calls++;
            if (Calls <= failures)
                throw new ConflictException("Ya existe un registro con esos datos.");
            return Task.CompletedTask;
        }
    }

    private static UpdateMyPreferencesCommandHandler Handler(
        INotificationPreferenceRepository repository, INotificationsUnitOfWork unitOfWork)
        => new(repository, unitOfWork, new FixedCurrentUser(NuevoId), new FixedClock(Ahora));

    [Fact]
    public async Task RF_NOT_07_H2_insercion_concurrente_de_la_preferencia_se_resuelve_sin_error()
    {
        // Hallazgo H2 (Asignación 3)
        // Arrange
        var deLaOtraPeticion = NotificationPreference.Create(NuevoId, true, Antes);
        var repository = new RacingPreferenceRepository(deLaOtraPeticion);
        var unitOfWork = new ConflictingUnitOfWork(failures: 1);

        // Act
        var exception = await Record.ExceptionAsync(
            () => Handler(repository, unitOfWork).Handle(new UpdateMyPreferencesCommand(false), CancellationToken.None));

        // Assert
        Assert.Null(exception);
        Assert.False(deLaOtraPeticion.EmailEnabled);
        Assert.Equal(Ahora, deLaOtraPeticion.UpdatedAt);
        Assert.Equal(1, repository.Adds);
        Assert.Equal(2, unitOfWork.Calls);
    }

    [Fact]
    public async Task RF_NOT_07_H2_si_el_reintento_vuelve_a_fallar_responde_409_controlado()
    {
        // Hallazgo H2 (Asignación 3): un solo reintento; después, 409 y nunca 500.
        // Arrange
        var repository = new RacingPreferenceRepository(NotificationPreference.Create(NuevoId, true, Antes));
        var unitOfWork = new ConflictingUnitOfWork(failures: 2);

        // Act
        var act = () => Handler(repository, unitOfWork).Handle(new UpdateMyPreferencesCommand(false), CancellationToken.None);

        // Assert
        await Assert.ThrowsAsync<ConflictException>(act);
        Assert.Equal(2, unitOfWork.Calls);
    }
}
