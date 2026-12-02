using Permissions.Application.Features.ApprovePermissionRequest;
using Permissions.Domain.PermissionRequests;
using Permissions.Test.Support;
using SharedKernel.Exceptions;
using static Permissions.Test.Support.TestPermissionDefinitions;

namespace Permissions.Test.Application;

// RF-VER-02: aprobar comprueba que los documentos adjuntos sigan existiendo.
public sealed class ApproveWithAttachmentsTests
{
    private static readonly DateTime Creada = new(2026, 12, 2, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Aprobada = new(2026, 12, 2, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid AnaId = Guid.Parse("aaaaaaaa-3333-3333-3333-333333333333");
    private static readonly Guid AdminId = Guid.Parse("cccccccc-3333-3333-3333-333333333333");

    private sealed class Escenario
    {
        public FakeDocumentAccess Documents { get; } = new();
        public FakePermissionGrantRepository Grants { get; } = new();
        public RecordingUnitOfWork UnitOfWork { get; } = new();
        public RecordingAuditTrail Audit { get; } = new();
        public Guid Cedula { get; }
        public Guid Licencia { get; }
        public PermissionRequest Solicitud { get; }
        public FakePermissionRequestRepository Requests { get; }

        public Escenario()
        {
            Cedula = Documents.Add(AnaId);
            Licencia = Documents.Add(AnaId);
            Solicitud = PermissionRequest.Create(AnaId, Verified, Creada,
                new Dictionary<string, Guid> { ["id-card"] = Cedula, ["license"] = Licencia });
            Requests = new FakePermissionRequestRepository(Solicitud);
        }

        public ApprovePermissionRequestCommandHandler Handler()
            => new(Requests, Grants, UnitOfWork, new FixedCurrentUser(AdminId), new FixedClock(Aprobada), Audit,
                documents: Documents);
    }

    [Fact]
    public async Task RF_VER_02_aprobar_con_adjunto_eliminado_responde_409_y_no_cambia()
    {
        // Arrange
        var e = new Escenario();
        e.Documents.Remove(e.Licencia);

        // Act
        var ex = await Record.ExceptionAsync(() =>
            e.Handler().Handle(new ApprovePermissionRequestCommand(e.Solicitud.Id), CancellationToken.None));

        // Assert
        var conflict = Assert.IsType<ConflictException>(ex);
        Assert.Equal(409, conflict.StatusCode);
        Assert.Equal("permission.attachment-missing", conflict.Code);
        Assert.Equal("Un documento adjunto fue eliminado. Rechaza la solicitud.", conflict.Message);
        Assert.Equal(PermissionRequestStatus.Pending, e.Solicitud.Status);
        Assert.Empty(e.Grants.Grants);
        Assert.Empty(e.Audit.Records);
        Assert.Equal(0, e.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task RF_VER_02_aprobar_con_adjuntos_concede_el_permiso()
    {
        // Arrange
        var e = new Escenario();

        // Act
        await e.Handler().Handle(new ApprovePermissionRequestCommand(e.Solicitud.Id), CancellationToken.None);

        // Assert
        Assert.Equal(PermissionRequestStatus.Applied, e.Solicitud.Status);
        var concesion = Assert.Single(e.Grants.Grants);
        Assert.Equal(AnaId, concesion.UserId);
        Assert.Equal("test.verified", concesion.PermissionCode);
        Assert.Single(e.Audit.Records);
        Assert.Equal(1, e.UnitOfWork.SaveCount);
    }
}
