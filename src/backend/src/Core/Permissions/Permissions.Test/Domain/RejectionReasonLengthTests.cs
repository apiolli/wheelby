using Permissions.Domain.PermissionRequests;
using Permissions.Domain.PermissionRequests.Exceptions;

namespace Permissions.Test.Domain;

// Hallazgo H1 (Asignación 3): el motivo de rechazo tiene como máximo 500 caracteres,
// validado en el dominio de origen. Antes se aceptaba de cualquier largo y el motor
// de notificaciones descartaba el aviso al solicitante.
public sealed class RejectionReasonLengthTests
{
    private static readonly DateTime Now = new(2026, 11, 28, 12, 0, 0, DateTimeKind.Utc);
    private static readonly Guid RequesterId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid AdministratorId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    [Fact]
    public void RF_NOT_02_H1_rechazar_con_motivo_de_mas_de_500_es_rechazado_y_sigue_pending()
    {
        // Hallazgo H1 (Asignación 3)
        // Arrange
        var request = PermissionRequest.Create(RequesterId, "core.demo-action", Now);
        var motivo = new string('x', 501);

        // Act
        var act = () => request.Reject(AdministratorId, Now, motivo);

        // Assert
        Assert.Throws<InvalidPermissionRequestDataException>(act);
        Assert.Equal(PermissionRequestStatus.Pending, request.Status);
        Assert.Null(request.RejectionReason);
        Assert.Null(request.ApproverId);
        Assert.Null(request.ResolvedAt);
    }

    [Fact]
    public void RF_NOT_02_rechazar_con_motivo_de_500_se_acepta()
    {
        // Borde de la corrección de H1 (Asignación 3): 500 caracteres siguen aceptándose. No es prueba de regresión: también pasa antes de la corrección.
        // Arrange
        var request = PermissionRequest.Create(RequesterId, "core.demo-action", Now);
        var motivo = new string('x', 500);

        // Act
        request.Reject(AdministratorId, Now, motivo);

        // Assert
        Assert.Equal(PermissionRequestStatus.Rejected, request.Status);
        Assert.Equal(500, request.RejectionReason!.Length);
    }

    [Fact]
    public void RF_NOT_02_motivo_largo_sobre_una_resuelta_prioriza_409()
    {
        // Borde de la corrección de H1 (Asignación 3): el largo se valida después de la máquina de estados. No es prueba de regresión: también pasa antes.
        // Arrange
        var request = PermissionRequest.Create(RequesterId, "core.demo-action", Now);
        request.Reject(AdministratorId, Now, "No corresponde");

        // Act
        var act = () => request.Reject(AdministratorId, Now, new string('x', 501));

        // Assert
        Assert.Throws<InvalidPermissionRequestTransitionException>(act);
        Assert.Equal("No corresponde", request.RejectionReason);
    }
}
