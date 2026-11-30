using AccessControl.Contracts;
using Audit.Application.Features.GetAuditEntry;
using Audit.Application.Features.ListAuditEntries;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace Audit.Infrastructure;

public static class AuditEndpoints
{
    // RF-AUD-06 y 07: solo lectura y solo para el Administrador. No hay ninguna otra ruta:
    // ni edición ni borrado. El rol se exige una sola vez, sobre el grupo (RD-06).
    public static IEndpointRouteBuilder MapAuditEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/admin/audit")
            .WithTags("Admin: audit")
            .RequireAuthorization(AccessControlPolicies.RequireAdministrator);

        // Los filtros llegan como texto: el validador responde 400 por campo (RD-07).
        admin.MapGet("/", async (
            string? userId,
            string? entityType,
            string? entityId,
            string? action,
            string? from,
            string? to,
            string? page,
            string? pageSize,
            [FromServices] ISender sender,
            CancellationToken ct)
            => Results.Ok(await sender.Send(
                new ListAuditEntriesQuery(userId, entityType, entityId, action, from, to, page, pageSize), ct)));

        admin.MapGet("/{id:guid}", async (Guid id, [FromServices] ISender sender, CancellationToken ct)
            => Results.Ok(await sender.Send(new GetAuditEntryQuery(id), ct)));

        return app;
    }
}
