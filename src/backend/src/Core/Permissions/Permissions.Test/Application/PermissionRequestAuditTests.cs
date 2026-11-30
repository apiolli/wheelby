using Audit.Contracts;
using Microsoft.EntityFrameworkCore;
using Permissions.Application.Features.ApprovePermissionRequest;
using Permissions.Application.Features.RejectPermissionRequest;
using Permissions.Domain.PermissionRequests;
using Permissions.Domain.PermissionRequests.Exceptions;
using Permissions.Infrastructure.Persistence;
using Permissions.Test.Support;

namespace Permissions.Test.Application;

// RF-AUD-02: handlers reales sobre PermissionsDbContext InMemory, con el IAuditTrail real.
// La solicitud y su registro se guardan en el mismo SaveChanges.
public sealed class PermissionRequestAuditTests
{
    private static readonly DateTime Creada = new(2026, 12, 1, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Resuelta = new(2026, 12, 1, 9, 30, 0, DateTimeKind.Utc);
    private static readonly Guid SolicitanteId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid AdministradorId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    private static async Task<(PermissionsDbContext Db, PermissionRequest Solicitud)> ConSolicitudPendiente()
    {
        var db = PermissionsDb.CreaContexto();
        var solicitud = PermissionRequest.Create(SolicitanteId, "core.demo-action", Creada);
        db.PermissionRequests.Add(solicitud);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return (db, solicitud);
    }

    private static ApprovePermissionRequestCommandHandler Aprobar(PermissionsDbContext db, Guid actorId)
        => new(new PermissionRequestRepository(db), new PermissionGrantRepository(db), new PermissionsUnitOfWork(db),
            new FixedCurrentUser(actorId), new FixedClock(Resuelta), new DbContextAuditTrail<PermissionsDbContext>(db));

    private static RejectPermissionRequestCommandHandler Rechazar(PermissionsDbContext db)
        => new(new PermissionRequestRepository(db), new PermissionsUnitOfWork(db),
            new FixedCurrentUser(AdministradorId), new FixedClock(Resuelta), new DbContextAuditTrail<PermissionsDbContext>(db));

    [Fact]
    public async Task RF_AUD_02_aprobar_registra_actor_y_estado_anterior_y_nuevo()
    {
        // Arrange
        var (db, solicitud) = await ConSolicitudPendiente();

        // Act
        await Aprobar(db, AdministradorId).Handle(new ApprovePermissionRequestCommand(solicitud.Id), default);

        // Assert
        var entry = Assert.Single(await db.Set<AuditEntry>().ToListAsync());
        Assert.Equal("permission.request-approved", entry.Action);
        Assert.Equal("PermissionRequest", entry.EntityType);
        Assert.Equal(solicitud.Id.ToString(), entry.EntityId);
        Assert.Equal(AdministradorId, entry.ActorId);
        Assert.Equal("usuario@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(Resuelta, entry.OccurredAt);
        Assert.Equal(DateTimeKind.Utc, entry.OccurredAt.Kind);
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Pending",
            ["permissionCode"] = "core.demo-action",
            ["requesterId"] = "11111111-1111-1111-1111-111111111111",
        }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Applied",
            ["permissionCode"] = "core.demo-action",
            ["requesterId"] = "11111111-1111-1111-1111-111111111111",
            ["resolvedBy"] = "22222222-2222-2222-2222-222222222222",
            ["resolvedAt"] = "2026-12-01T09:30:00Z",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_02_rechazar_registra_el_motivo_en_el_valor_nuevo()
    {
        // Arrange
        var (db, solicitud) = await ConSolicitudPendiente();

        // Act
        await Rechazar(db).Handle(new RejectPermissionRequestCommand(solicitud.Id, "  Falta el documento  "), default);

        // Assert
        var entry = Assert.Single(await db.Set<AuditEntry>().ToListAsync());
        Assert.Equal("permission.request-rejected", entry.Action);
        Assert.Equal("PermissionRequest", entry.EntityType);
        Assert.Equal(solicitud.Id.ToString(), entry.EntityId);
        Assert.Equal(AdministradorId, entry.ActorId);
        Assert.Equal("usuario@wheelby.dev", entry.ActorEmail);
        Assert.Equal("Administrator", entry.ActorRole);
        Assert.Equal(Resuelta, entry.OccurredAt);
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Pending",
            ["permissionCode"] = "core.demo-action",
            ["requesterId"] = "11111111-1111-1111-1111-111111111111",
        }, AuditJson.Keys(entry.OldValues));
        Assert.Equal(new Dictionary<string, string>
        {
            ["status"] = "Rejected",
            ["permissionCode"] = "core.demo-action",
            ["requesterId"] = "11111111-1111-1111-1111-111111111111",
            ["resolvedBy"] = "22222222-2222-2222-2222-222222222222",
            ["resolvedAt"] = "2026-12-01T09:30:00Z",
            ["rejectionReason"] = "Falta el documento",
        }, AuditJson.Keys(entry.NewValues));
    }

    [Fact]
    public async Task RF_AUD_02_aprobar_la_propia_solicitud_no_deja_registro()
    {
        // Arrange
        var (db, solicitud) = await ConSolicitudPendiente();

        // Act
        var ex = await Record.ExceptionAsync(
            () => Aprobar(db, SolicitanteId).Handle(new ApprovePermissionRequestCommand(solicitud.Id), default));

        // Assert
        Assert.IsType<CannotResolveOwnPermissionRequestException>(ex);
        Assert.Empty(await db.Set<AuditEntry>().ToListAsync());
    }

    [Fact]
    public async Task RF_AUD_02_rechazar_sin_motivo_no_deja_registro()
    {
        // Arrange
        var (db, solicitud) = await ConSolicitudPendiente();

        // Act
        var ex = await Record.ExceptionAsync(
            () => Rechazar(db).Handle(new RejectPermissionRequestCommand(solicitud.Id, "   "), default));

        // Assert
        Assert.NotNull(ex);
        Assert.Empty(await db.Set<AuditEntry>().ToListAsync());
    }
}
