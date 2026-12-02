using Permissions.Contracts;
using Wheelby.Contracts;

namespace Wheelby.Infrastructure.Permissions;

// Permiso que el módulo Wheelby registra en el catálogo de permisos.
// RF-ANF-01: política de anfitriones. Para pedirlo hace falta la cuenta verificada, la matrícula
// del vehículo y aceptar los términos vigentes. Quien ya lo tiene lo conserva.
internal sealed class PublishVehiclePermissionDefinition : IPermissionDefinition
{
    // Al cambiar los términos, sube esta versión y la de src/frontend/src/features/profile/host-terms.ts.
    public const string HostTermsVersion = "anfitrion-2026-12";

    public string Code => WheelbyPermissionCodes.PublishVehicle;
    public string Description => "Permite publicar vehículos en el marketplace de Wheelby.";
    public string DisplayName => "Anfitrión";
    public IReadOnlyList<string> PrerequisiteCodes => [WheelbyPermissionCodes.ReserveVehicle];
    public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
        [new("vehicle-registration", "Matrícula del vehículo a tu nombre", DocumentTypes.PdfOrImage)];
    public string? TermsVersion => HostTermsVersion;
}
