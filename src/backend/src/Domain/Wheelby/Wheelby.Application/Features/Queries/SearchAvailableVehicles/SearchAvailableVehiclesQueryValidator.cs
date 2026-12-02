using FluentValidation;
using Wheelby.Domain.Locations;
using Wheelby.Domain.Vehicles;

namespace Wheelby.Application.Features.SearchAvailableVehicles;

// Valida solo la forma de la consulta (RD-07).
internal sealed class SearchAvailableVehiclesQueryValidator : AbstractValidator<SearchAvailableVehiclesQuery>
{
    public const int MaxDays = 365;
    public const int MaxPageSize = 100;

    public SearchAvailableVehiclesQueryValidator()
    {
        RuleFor(x => x.From)
            .NotEmpty().WithMessage("La fecha de inicio es obligatoria.");

        RuleFor(x => x.To)
            .NotEmpty().WithMessage("La fecha de fin es obligatoria.");

        RuleFor(x => x)
            .Must(x => x.To > x.From)
            .WithMessage("La fecha de fin debe ser posterior a la de inicio.");

        RuleFor(x => x)
            .Must(x => (x.To - x.From).TotalDays <= MaxDays)
            .WithMessage($"El rango de fechas no puede exceder los {MaxDays} días.");

        // Código ISO 4217: exactamente 3 letras. El endpoint lo normaliza a mayúsculas.
        RuleFor(x => x.Currency)
            .Matches("^[A-Z]{3}$").When(x => x.Currency is not null)
            .WithMessage("La moneda debe ser un código de 3 letras, por ejemplo USD.");

        // RF-CAT-04: una ciudad desconocida es un 400, nunca una lista vacía en silencio.
        RuleFor(x => x.City)
            .Must(c => DominicanMunicipalities.TryResolve(c, out _))
            .When(x => !string.IsNullOrWhiteSpace(x.City))
            .WithMessage("No conocemos ese municipio.");

        RuleFor(x => x.Type).IsInEnum().When(x => x.Type is not null)
            .WithMessage("El tipo debe ser Car, Motorcycle, Bicycle, Scooter u Other.");

        RuleFor(x => x.Page).GreaterThanOrEqualTo(1).WithMessage("La página debe ser 1 o mayor.");
        RuleFor(x => x.PageSize).InclusiveBetween(1, MaxPageSize)
            .WithMessage($"El tamaño de página debe estar entre 1 y {MaxPageSize}.");
    }
}
