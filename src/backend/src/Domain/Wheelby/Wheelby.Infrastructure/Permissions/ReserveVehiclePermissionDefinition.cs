using Permissions.Contracts;
using Wheelby.Contracts;

namespace Wheelby.Infrastructure.Permissions;

// RF-VER-05: verificación de cuenta. Hace falta para reservar. Un Administrador revisa la cédula
// y la licencia y aprueba o rechaza con un motivo.
internal sealed class ReserveVehiclePermissionDefinition : IPermissionDefinition
{
    public string Code => WheelbyPermissionCodes.ReserveVehicle;
    public string DisplayName => "Verificación de cuenta";
    public string Description => "Permite reservar vehículos. Requiere cédula y licencia de conducir.";
    public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
    [
        new("identity-card", "Cédula de identidad (ambas caras)", DocumentTypes.PdfOrImage),
        new("driver-license", "Licencia de conducir vigente", DocumentTypes.PdfOrImage),
    ];
}
