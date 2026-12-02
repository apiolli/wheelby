using Documents.Contracts;

namespace Permissions.Test.Support;

// Doble de IDocumentAccess: los documentos que cada prueba decide. Uno que se quita ya "no existe".
public sealed class FakeDocumentAccess : IDocumentAccess
{
    private readonly Dictionary<Guid, DocumentInfo> _documents = [];

    public Guid Add(Guid ownerId, string contentType = "application/pdf", string fileName = "archivo.pdf")
    {
        var id = Guid.NewGuid();
        _documents[id] = new DocumentInfo(id, ownerId, fileName, contentType, 1024);
        return id;
    }

    public void Remove(Guid documentId) => _documents.Remove(documentId);

    public Task<DocumentInfo?> GetInfoAsync(Guid documentId, CancellationToken cancellationToken = default)
        => Task.FromResult(_documents.GetValueOrDefault(documentId));

    public Task<DocumentFile?> OpenReadAsync(Guid documentId, CancellationToken cancellationToken = default)
        => Task.FromResult<DocumentFile?>(null);
}
