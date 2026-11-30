using System.Text.Json;

namespace AccessControl.Test.TestSupport;

// Convierte un objeto JSON del historial en clave → valor para compararlo clave por clave.
// Los textos quedan sin comillas; números, booleanos y null quedan como su texto JSON.
internal static class AuditJson
{
    public static Dictionary<string, string> Keys(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.EnumerateObject().ToDictionary(
            p => p.Name,
            p => p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString()! : p.Value.GetRawText());
    }
}
