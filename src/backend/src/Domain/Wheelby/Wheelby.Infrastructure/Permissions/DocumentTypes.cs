namespace Wheelby.Infrastructure.Permissions;

// Tipos de archivo que se aceptan como adjunto de una solicitud de Wheelby.
internal static class DocumentTypes
{
    public static readonly IReadOnlyList<string> PdfOrImage = ["application/pdf", "image/jpeg", "image/png"];
}
