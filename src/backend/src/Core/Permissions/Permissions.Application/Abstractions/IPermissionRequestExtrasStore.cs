namespace Permissions.Application.Abstractions;

// RF-VER-03: adjuntos y términos de varias solicitudes a la vez, para completar el resumen paginado
// que ya devuelve IPermissionRequestReadStore (que no cambia).
public interface IPermissionRequestExtrasStore
{
    Task<IReadOnlyDictionary<Guid, PermissionRequestExtras>> GetAsync(
        IReadOnlyCollection<Guid> requestIds, CancellationToken cancellationToken);
}

public sealed record PermissionRequestExtras(
    IReadOnlyList<PermissionRequestExtras.Attachment> Attachments,
    string? TermsVersion,
    DateTime? TermsAcceptedAt)
{
    public sealed record Attachment(string Key, Guid DocumentId);
}
