using System.Text.Json;
using Audit.Application.Features.GetAuditEntry;
using Audit.Application.Features.ListAuditEntries;
using Audit.Infrastructure.Persistence;
using Audit.Test.TestSupport;
using SharedKernel.Exceptions;

namespace Audit.Test.Application;

// RF-AUD-07: filtros combinables, rango de días inclusivo y orden OccurredAt DESC.
public sealed class ListAuditEntriesTests
{
    [Fact]
    public async Task RF_AUD_07_filtra_por_usuario()
    {
        // Arrange
        var db = new AuditDb();
        var deAna = await db.AddAsync(AuditDb.Utc(1), actorId: AuditDb.Ana);
        await db.AddAsync(AuditDb.Utc(1), actorId: AuditDb.Admin);

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(UserId: "11111111-1111-1111-1111-111111111111"), CancellationToken.None);

        // Assert
        var item = Assert.Single(result.Items);
        Assert.Equal(deAna.Id, item.Id);
        Assert.Equal(AuditDb.Ana, item.ActorId);
        Assert.Equal(1, result.TotalItems);
    }

    [Fact]
    public async Task RF_AUD_07_filtra_por_entidad_y_id()
    {
        // Arrange
        var db = new AuditDb();
        var buscado = await db.AddAsync(AuditDb.Utc(1), entityType: "Document",
            entityId: "44444444-4444-4444-4444-444444444444", action: "document.uploaded");
        await db.AddAsync(AuditDb.Utc(1), entityType: "Document",
            entityId: "55555555-5555-5555-5555-555555555555", action: "document.uploaded");
        await db.AddAsync(AuditDb.Utc(1), entityType: "User", entityId: "44444444-4444-4444-4444-444444444444");

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(EntityType: "document", EntityId: "44444444-4444-4444-4444-444444444444"),
            CancellationToken.None);

        // Assert
        var item = Assert.Single(result.Items);
        Assert.Equal(buscado.Id, item.Id);
        Assert.Equal("Document", item.EntityType);
    }

    [Fact]
    public async Task RF_AUD_07_filtra_por_accion()
    {
        // Arrange
        var db = new AuditDb();
        var deshabilitar = await db.AddAsync(AuditDb.Utc(1), action: "user.disabled");
        await db.AddAsync(AuditDb.Utc(1), action: "user.enabled");

        // Act
        var result = await db.Handler.Handle(new ListAuditEntriesQuery(Action: "user.disabled"), CancellationToken.None);

        // Assert
        Assert.Equal(deshabilitar.Id, Assert.Single(result.Items).Id);
    }

    [Fact]
    public async Task RF_AUD_07_rango_incluye_el_ultimo_dia_completo()
    {
        // Arrange
        var db = new AuditDb();
        var antes = await db.AddAsync(new DateTime(2026, 11, 30, 23, 59, 59, DateTimeKind.Utc));
        var inicio = await db.AddAsync(AuditDb.Utc(1, 0, 0));
        var medio = await db.AddAsync(AuditDb.Utc(2));
        var finDelUltimoDia = await db.AddAsync(new DateTime(2026, 12, 3, 23, 59, 59, DateTimeKind.Utc).AddTicks(9_999_999));
        var despues = await db.AddAsync(AuditDb.Utc(4, 0, 0));

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(From: "2026-12-01", To: "2026-12-03"), CancellationToken.None);

        // Assert
        Assert.Equal(new[] { finDelUltimoDia.Id, medio.Id, inicio.Id }, result.Items.Select(i => i.Id));
        Assert.DoesNotContain(result.Items, i => i.Id == antes.Id || i.Id == despues.Id);
    }

    [Fact]
    public async Task RF_AUD_07_rango_de_un_solo_dia()
    {
        // Arrange
        var db = new AuditDb();
        var temprano = await db.AddAsync(AuditDb.Utc(2, 0, 0));
        var tarde = await db.AddAsync(AuditDb.Utc(2, 23, 59));
        await db.AddAsync(AuditDb.Utc(1, 23, 59));
        await db.AddAsync(AuditDb.Utc(3, 0, 0));

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(From: "2026-12-02", To: "2026-12-02"), CancellationToken.None);

        // Assert
        Assert.Equal(new[] { tarde.Id, temprano.Id }, result.Items.Select(i => i.Id));
    }

    [Fact]
    public async Task RF_AUD_07_registro_un_tick_despues_del_ultimo_dia_no_entra()
    {
        // Arrange
        var db = new AuditDb();
        await db.AddAsync(new DateTime(2026, 12, 4, 0, 0, 0, DateTimeKind.Utc));

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(From: "2026-12-01", To: "2026-12-03"), CancellationToken.None);

        // Assert
        Assert.Empty(result.Items);
        Assert.Equal(0, result.TotalItems);
    }

    [Fact]
    public async Task RF_AUD_07_filtros_combinados_y_paginacion()
    {
        // Arrange
        var db = new AuditDb();
        for (var day = 1; day <= 5; day++)
            await db.AddAsync(AuditDb.Utc(day), actorId: AuditDb.Ana);
        await db.AddAsync(AuditDb.Utc(3), actorId: AuditDb.Admin);

        // Act
        var result = await db.Handler.Handle(
            new ListAuditEntriesQuery(UserId: AuditDb.Ana.ToString(), From: "2026-12-02", To: "2026-12-05",
                Page: "2", PageSize: "3"),
            CancellationToken.None);

        // Assert
        Assert.Equal(4, result.TotalItems);
        Assert.Equal(2, result.TotalPages);
        Assert.Equal(2, result.Page);
        Assert.True(result.HasPreviousPage);
        Assert.False(result.HasNextPage);
        Assert.Equal(AuditDb.Utc(2), Assert.Single(result.Items).OccurredAt);
    }

    [Fact]
    public async Task RF_AUD_07_los_valores_viajan_como_objetos_json()
    {
        // Arrange
        var db = new AuditDb();
        var entry = await db.AddAsync(AuditDb.Utc(1));

        // Act
        var dto = await new GetAuditEntryQueryHandler(new AuditReadStore(db.Context))
            .Handle(new GetAuditEntryQuery(entry.Id), CancellationToken.None);

        // Assert
        Assert.Equal(JsonValueKind.Object, dto.OldValues.ValueKind);
        Assert.Equal("Standard", dto.OldValues.GetProperty("role").GetString());
        Assert.Equal("Administrator", dto.NewValues.GetProperty("role").GetString());
        Assert.Equal(DateTimeKind.Utc, dto.OccurredAt.Kind);
    }

    [Fact]
    public async Task RF_AUD_07_registro_inexistente_responde_404()
    {
        // Arrange
        var db = new AuditDb();

        // Act
        var ex = await Record.ExceptionAsync(() => new GetAuditEntryQueryHandler(new AuditReadStore(db.Context))
            .Handle(new GetAuditEntryQuery(Guid.Parse("99999999-9999-9999-9999-999999999999")), CancellationToken.None));

        // Assert
        Assert.IsType<NotFoundException>(ex);
    }
}
