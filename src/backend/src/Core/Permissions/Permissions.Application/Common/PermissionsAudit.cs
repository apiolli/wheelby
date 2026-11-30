using AccessControl.Contracts;
using Audit.Contracts;
using Permissions.Domain.PermissionRequests;

namespace Permissions.Application.Common;

// RF-AUD-02: arma los registros de auditoría de una solicitud de permiso.
public static class PermissionsAudit
{
    // Clave del IAuditTrail de este módulo: escribe en PermissionsDbContext, el mismo
    // SaveChanges que la solicitud. Sin clave, el último módulo registrado ganaría.
    public const string TrailKey = "permissions";

    public static AuditActor Actor(ICurrentUser user) => new(user.Id, user.Email, user.Role);

    public static object Before(PermissionRequest request) => new
    {
        status = request.Status.ToString(),
        permissionCode = request.PermissionCode,
        requesterId = request.RequesterId,
    };

    public static AuditRecord Approved(PermissionRequest request, object before, ICurrentUser user, DateTime utcNow)
        => new(
            AuditActions.PermissionRequestApproved,
            AuditEntityTypes.PermissionRequest,
            request.Id.ToString(),
            Actor(user),
            before,
            new
            {
                status = request.Status.ToString(),
                permissionCode = request.PermissionCode,
                requesterId = request.RequesterId,
                resolvedBy = request.ApproverId,
                resolvedAt = request.ResolvedAt,
            },
            utcNow);

    public static AuditRecord Rejected(PermissionRequest request, object before, ICurrentUser user, DateTime utcNow)
        => new(
            AuditActions.PermissionRequestRejected,
            AuditEntityTypes.PermissionRequest,
            request.Id.ToString(),
            Actor(user),
            before,
            new
            {
                status = request.Status.ToString(),
                permissionCode = request.PermissionCode,
                requesterId = request.RequesterId,
                resolvedBy = request.ApproverId,
                resolvedAt = request.ResolvedAt,
                rejectionReason = request.RejectionReason,
            },
            utcNow);
}
