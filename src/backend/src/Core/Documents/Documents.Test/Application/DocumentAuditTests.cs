using System.Text;
using Audit.Contracts;
using Documents.Application.Features.DeleteDocument;
using Documents.Application.Features.UploadDocument;
using Documents.Domain.Documents.Exceptions;
using Documents.Infrastructure.Persistence;
using Documents.Test.TestSupport;
using Microsoft.EntityFrameworkCore;

namespace Documents.Test.Application;

// RF-AUD-03: handlers reales sobre DocumentsDbContext InMemory, con el IAuditTrail real.
public sealed class DocumentAuditTests
{
    private static readonly Guid Propietario = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private static readonly Guid Administrador = Guid.Parse("33333333-3333-3333-3333-333333333333");

    private static UploadDocumentCommand Archivo()
    {
        var bytes = Encoding.UTF8.GetBytes("hola");
        return new UploadDocumentCommand("contrato.pdf", "application/pdf", bytes.Length, new MemoryStream(bytes));
    }

    private static UploadDocumentCommandHandler Subir(DocumentsDbContext db, InMemoryFileStorage storage)
        => new(new DocumentRepository(db), storage, new DocumentsUnitOfWork(db),
            new MutableCurrentUser(Propietario) { Email = "ana@wheelby.dev" }, new FixedClock(Moments.T0),
            new DbContextAuditTrail<DocumentsDbContext>(db));

    [Fact]
    public async Task RF_AUD_03_subir_registra_el_documento_con_estado_anterior_absent()
    {
        // Arrange
        var db = DocumentsDb.Create();

        // Act
        var id = await Subir(db, new InMemoryFileStorage()).Handle(Archivo(), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.Set<AuditEntry>().ToListAsync());
        Assert.Equal("document.uploaded", entry.Action);
        Assert.Equal("Document", entry.EntityType);
        Assert.Equal(id.ToString(), entry.EntityId);
        Assert.Equal(Propietario, entry.ActorId);
        Assert.Equal("ana@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Standard", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 11, 1, 10, 0, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string> { ["state"] = "absent" }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["state"] = "active",
            ["ownerId"] = "22222222-2222-2222-2222-222222222222",
            ["fileName"] = "contrato.pdf",
            ["contentType"] = "application/pdf",
            ["sizeBytes"] = "4",
            ["uploadedAt"] = "2026-11-01T10:00:00Z",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_03_eliminar_registra_active_a_deleted()
    {
        // Arrange
        var db = DocumentsDb.Create();
        var documento = Moments.NewDocument(Propietario);
        db.Documents.Add(documento);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var handler = new DeleteDocumentCommandHandler(
            new DocumentRepository(db), new DocumentsUnitOfWork(db),
            new MutableCurrentUser(Administrador, "Administrator") { Email = "admin@wheelby.dev" },
            new FixedClock(Moments.T1), new DbContextAuditTrail<DocumentsDbContext>(db));

        // Act
        await handler.Handle(new DeleteDocumentCommand(documento.Id), CancellationToken.None);

        // Assert
        var entry = Assert.Single(await db.Set<AuditEntry>().ToListAsync());
        Assert.Equal("document.deleted", entry.Action);
        Assert.Equal("Document", entry.EntityType);
        Assert.Equal(documento.Id.ToString(), entry.EntityId);
        Assert.Equal(Administrador, entry.ActorId);
        Assert.Equal("admin@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(new DateTime(2026, 11, 2, 10, 0, 0, DateTimeKind.Utc), entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string>
        {
            ["state"] = "active",
            ["ownerId"] = "22222222-2222-2222-2222-222222222222",
            ["fileName"] = "contrato.pdf",
            ["contentType"] = "application/pdf",
            ["sizeBytes"] = "1234",
        }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["state"] = "deleted",
            ["ownerId"] = "22222222-2222-2222-2222-222222222222",
            ["fileName"] = "contrato.pdf",
            ["contentType"] = "application/pdf",
            ["sizeBytes"] = "1234",
            ["deletedAt"] = "2026-11-02T10:00:00Z",
            ["deletedBy"] = "33333333-3333-3333-3333-333333333333",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_03_si_el_guardado_falla_no_queda_registro_ni_archivo()
    {
        // Arrange
        var db = DocumentsDb.Create();
        var storage = new InMemoryFileStorage();
        var handler = new UploadDocumentCommandHandler(
            new DocumentRepository(db), storage, new RecordingUnitOfWork(fail: true),
            new MutableCurrentUser(Propietario), new FixedClock(Moments.T0),
            new DbContextAuditTrail<DocumentsDbContext>(db));

        // Act
        var ex = await Record.ExceptionAsync(() => handler.Handle(Archivo(), CancellationToken.None));

        // Assert
        Assert.IsType<InvalidOperationException>(ex);
        Assert.Empty(storage.Files);
        Assert.Empty(await db.Set<AuditEntry>().ToListAsync());
        Assert.Empty(await db.Documents.ToListAsync());
    }

    [Fact]
    public async Task RF_AUD_03_eliminar_un_documento_ajeno_no_deja_registro()
    {
        // Arrange
        var db = DocumentsDb.Create();
        var documento = Moments.NewDocument(Propietario);
        db.Documents.Add(documento);
        await db.SaveChangesAsync();
        var handler = new DeleteDocumentCommandHandler(
            new DocumentRepository(db), new DocumentsUnitOfWork(db),
            new MutableCurrentUser(Guid.Parse("44444444-4444-4444-4444-444444444444")),
            new FixedClock(Moments.T1), new DbContextAuditTrail<DocumentsDbContext>(db));

        // Act
        var ex = await Record.ExceptionAsync(
            () => handler.Handle(new DeleteDocumentCommand(documento.Id), CancellationToken.None));

        // Assert
        Assert.NotNull(ex);
        Assert.IsNotType<DocumentNotFoundException>(ex);
        Assert.Empty(await db.Set<AuditEntry>().ToListAsync());
    }
}
