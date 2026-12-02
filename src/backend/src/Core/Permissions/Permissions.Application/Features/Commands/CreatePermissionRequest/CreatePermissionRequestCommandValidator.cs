using FluentValidation;
using Permissions.Domain.PermissionRequests;

namespace Permissions.Application.Features.CreatePermissionRequest;

internal sealed class CreatePermissionRequestCommandValidator : AbstractValidator<CreatePermissionRequestCommand>
{
    public CreatePermissionRequestCommandValidator()
    {
        RuleFor(x => x.PermissionCode)
            .NotEmpty().WithMessage("El código de permiso es obligatorio.")
            .Must(PermissionCodeRules.IsValid)
            .WithMessage(
                $"El código de permiso debe tener un formato válido " +
                $"(minúsculas, dígitos, puntos y guiones; máximo {PermissionCodeRules.MaxLength} caracteres).");

        // RF-VER-01: solo la forma de cada adjunto. Qué claves pide el permiso lo decide el handler
        // con la definición del catálogo.
        RuleForEach(x => x.Attachments).ChildRules(attachment =>
        {
            attachment.RuleFor(a => a.Key)
                .NotEmpty().WithMessage("La clave del adjunto es obligatoria.")
                .MaximumLength(PermissionRequestAttachment.KeyMaxLength)
                .WithMessage($"La clave del adjunto tiene como máximo {PermissionRequestAttachment.KeyMaxLength} caracteres.");

            attachment.RuleFor(a => a.DocumentId)
                .NotEmpty().WithMessage("El documento adjunto es obligatorio.");
        });
    }
}
