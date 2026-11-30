using AccessControl.Contracts;
using FluentValidation;
using MediatR;
using Notifications.Application.Abstractions;
using Notifications.Domain.Inbox;
using Shared.Application.Abstractions;
using SharedKernel.Exceptions;

namespace Notifications.Application.Features.Preferences;

public sealed record NotificationPreferencesDTO(bool EmailEnabled);

// GET /notifications/preferences (RF-NOT-07). Sin userId: siempre la del usuario de la sesión.
public sealed record GetMyPreferencesQuery : IQuery<NotificationPreferencesDTO>;

internal sealed class GetMyPreferencesQueryHandler(
    INotificationPreferenceRepository preferences,
    ICurrentUser currentUser) : IRequestHandler<GetMyPreferencesQuery, NotificationPreferencesDTO>
{
    public async Task<NotificationPreferencesDTO> Handle(GetMyPreferencesQuery request, CancellationToken cancellationToken)
    {
        var preference = await preferences.GetAsync(currentUser.Id, cancellationToken);
        return new NotificationPreferencesDTO(preference?.EmailEnabled ?? NotificationPreference.DefaultEmailEnabled);
    }
}

// PUT /notifications/preferences con { "emailEnabled": false } (RF-NOT-07).
public sealed record UpdateMyPreferencesCommand(bool? EmailEnabled) : ICommand;

internal sealed class UpdateMyPreferencesCommandValidator : AbstractValidator<UpdateMyPreferencesCommand>
{
    public UpdateMyPreferencesCommandValidator()
    {
        RuleFor(x => x.EmailEnabled)
            .NotNull().WithMessage("emailEnabled es obligatorio (true o false).")
            .OverridePropertyName("emailEnabled");
    }
}

internal sealed class UpdateMyPreferencesCommandHandler(
    INotificationPreferenceRepository preferences,
    INotificationsUnitOfWork unitOfWork,
    ICurrentUser currentUser,
    IClock clock) : IRequestHandler<UpdateMyPreferencesCommand, Unit>
{
    public async Task<Unit> Handle(UpdateMyPreferencesCommand request, CancellationToken cancellationToken)
    {
        var emailEnabled = request.EmailEnabled!.Value;
        var preference = await preferences.GetAsync(currentUser.Id, cancellationToken);

        if (preference is null)
        {
            await preferences.AddAsync(
                NotificationPreference.Create(currentUser.Id, emailEnabled, clock.UtcNow), cancellationToken);

            try
            {
                await unitOfWork.SaveChangesAsync(cancellationToken);
                return Unit.Value;
            }
            catch (ConflictException)
            {
                // Hallazgo H2 (Asignación 3): otra petición del mismo usuario insertó la fila
                // entre la lectura y el guardado. Se relee y se actualiza una sola vez más;
                // si vuelve a fallar, sale el 409 controlado, nunca un 500.
                preference = await preferences.GetAsync(currentUser.Id, cancellationToken)
                    ?? throw new ConflictException("No se pudo guardar la preferencia. Vuelve a intentarlo.");
            }
        }

        preference.SetEmailEnabled(emailEnabled, clock.UtcNow);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
