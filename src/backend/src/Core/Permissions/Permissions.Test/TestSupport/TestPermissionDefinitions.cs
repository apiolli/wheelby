using Permissions.Contracts;

namespace Permissions.Test.Support;

// Definiciones de prueba con requisitos, propias de Permissions.Test (no las de Wheelby, RD-03).
public static class TestPermissionDefinitions
{
    public const string Verified = "test.verified";
    public const string Host = "test.host";
    public const string HostTerms = "terminos-prueba-1";

    public static readonly IReadOnlyList<string> PdfOrImage = ["application/pdf", "image/jpeg", "image/png"];

    // Pide dos documentos, sin requisito previo ni términos.
    public sealed class VerifiedDefinition : IPermissionDefinition
    {
        public string Code => Verified;
        public string Description => "Cuenta verificada de prueba.";
        public string DisplayName => "Verificación de cuenta";
        public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
        [
            new("id-card", "Cédula de prueba", PdfOrImage),
            new("license", "Licencia de prueba", PdfOrImage),
        ];
    }

    // Exige tener Verified, un documento y aceptar términos.
    public sealed class HostDefinition : IPermissionDefinition
    {
        public string Code => Host;
        public string Description => "Anfitrión de prueba.";
        public string DisplayName => "Anfitrión";
        public IReadOnlyList<string> PrerequisiteCodes => [Verified];
        public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
            [new("registration", "Matrícula de prueba", PdfOrImage)];
        public string? TermsVersion => HostTerms;
    }

    public sealed class DemoDefinition : IPermissionDefinition
    {
        public string Code => PermissionCodes.DemoAction;
        public string Description => "Acción de demostración.";
    }
}
