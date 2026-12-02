using AccessControl.Contracts;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Permissions.Application.Features.ApprovePermissionRequest;
using Permissions.Application.Features.PermissionRequestsReport;
using Permissions.Application.Common;
using Permissions.Application.DTOs;
using Permissions.Application.Features.CreatePermissionRequest;
using Permissions.Application.Features.DescribePermissionRequests;
using Permissions.Application.Features.GetPermissionCatalog;
using Permissions.Application.Features.ListMyPermissions;
using Permissions.Application.Features.ExecuteDemoAction;
using Permissions.Application.Features.ListMyRequests;
using Permissions.Application.Features.ListPendingRequests;
using Permissions.Application.Features.RejectPermissionRequest;

namespace Permissions.Infrastructure;

public static class PermissionsEndpoints
{
    public static IEndpointRouteBuilder MapPermissionsEndpoints(this IEndpointRouteBuilder app)
    {
        MapPermissionEndpoints(app);
        MapAdminPermissionEndpoints(app);
        MapReportEndpoints(app);
        return app;
    }

    // RF-REP-01: los dos roles entran; el handler limita al Estándar a lo suyo (RF-REP-04).
    private static void MapReportEndpoints(IEndpointRouteBuilder app)
    {
        var reports = app.MapGroup("/reports")
            .WithTags("Reports")
            .RequireAuthorization();

        reports.MapGet("/permission-requests", async (
            string? from,
            string? to,
            [FromServices] ISender sender,
            CancellationToken ct)
            => Results.Ok(await sender.Send(new PermissionRequestsReportQuery(from, to), ct)));
    }

    private static void MapPermissionEndpoints(IEndpointRouteBuilder app)
    {
        var permissions = app.MapGroup("/permissions")
            .WithTags("Permissions")
            .RequireAuthorization();

        permissions.MapPost("/requests", async (
            CreatePermissionRequestRequest request,
            ISender sender,
            CancellationToken ct) =>
        {
            var id = await sender.Send(
                new CreatePermissionRequestCommand(
                    request.PermissionCode,
                    request.Attachments?.Select(a => new PermissionAttachmentInput(a.Key ?? "", a.DocumentId)).ToList(),
                    request.AcceptTerms ?? false),
                ct);

            return Results.Json(new { id }, statusCode: StatusCodes.Status201Created);
        });

        permissions.MapGet("/requests/mine", async (
            int? page,
            int? pageSize,
            ISender sender,
            CancellationToken ct)
            => Results.Ok(await DescribeAsync(
                sender, await sender.Send(new ListMyRequestsQuery(page ?? 1, pageSize ?? 20), ct), ct)));

        // RF-VER-04: el catálogo con los requisitos de cada permiso, y los concedidos al usuario.
        permissions.MapGet("/catalog", async (ISender sender, CancellationToken ct)
            => Results.Ok(await sender.Send(new GetPermissionCatalogQuery(), ct)));

        permissions.MapGet("/mine", async (ISender sender, CancellationToken ct)
            => Results.Ok(await sender.Send(new ListMyPermissionsQuery(), ct)));

        permissions.MapPost("/demo-action", async (ISender sender, CancellationToken ct)
            => Results.Ok(await sender.Send(new ExecuteDemoActionCommand(), ct)));
    }

    // La exigencia de rol se declara una sola vez, sobre el grupo de rutas
    // de administración (RD-06). Ningún handler vuelve a comprobar el rol.
    private static void MapAdminPermissionEndpoints(IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/admin/permissions")
            .WithTags("Admin: permissions")
            .RequireAuthorization(AccessControlPolicies.RequireAdministrator);

        admin.MapGet("/requests", async (
            int? page,
            int? pageSize,
            ISender sender,
            CancellationToken ct)
            => Results.Ok(await DescribeAsync(
                sender, await sender.Send(new ListPendingRequestsQuery(page ?? 1, pageSize ?? 20), ct), ct)));

        admin.MapPost("/requests/{id:guid}/approve", async (
            Guid id,
            ISender sender,
            CancellationToken ct) =>
        {
            await sender.Send(new ApprovePermissionRequestCommand(id), ct);
            return Results.NoContent();
        });

        admin.MapPost("/requests/{id:guid}/reject", async (
            Guid id,
            RejectPermissionRequestRequest request,
            ISender sender,
            CancellationToken ct) =>
        {
            await sender.Send(new RejectPermissionRequestCommand(id, request.Reason), ct);
            return Results.NoContent();
        });
    }

    // RF-VER-01 y RF-ANF-01: attachments y acceptTerms son opcionales; un permiso sin requisitos
    // se pide como antes, solo con permissionCode.
    // RF-VER-03: la misma página, con nombre visible, adjuntos y términos.
    private static async Task<PagedResult<PermissionRequestDTO>> DescribeAsync(
        ISender sender, PagedResult<PermissionRequestSummaryDTO> page, CancellationToken ct)
        => new(await sender.Send(new DescribePermissionRequestsQuery(page.Items), ct),
            page.Page, page.PageSize, page.TotalItems);

    private sealed record CreatePermissionRequestRequest(
        string PermissionCode,
        IReadOnlyList<AttachmentRequest>? Attachments = null,
        bool? AcceptTerms = null);

    private sealed record AttachmentRequest(string? Key, Guid DocumentId);
    private sealed record RejectPermissionRequestRequest(string? Reason);
}
