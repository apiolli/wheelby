using System.Globalization;
using Audit.Application.Abstractions;
using Audit.Application.Common;
using Audit.Application.DTOs;
using Audit.Contracts;
using FluentValidation;
using MediatR;
using Shared.Application.Abstractions;

namespace Audit.Application.Features.ListAuditEntries;

// GET /admin/audit (RF-AUD-07). Todos los filtros son opcionales, se combinan y llegan como texto.
// userId es quien actuó (ActorId). from y to son fechas yyyy-MM-dd inclusivas (distinto de /reports).
public sealed record ListAuditEntriesQuery(
    string? UserId = null,
    string? EntityType = null,
    string? EntityId = null,
    string? Action = null,
    string? From = null,
    string? To = null,
    string? Page = null,
    string? PageSize = null) : IQuery<PagedResult<AuditEntryDTO>>;

internal static class AuditQueryParsing
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;
    public const string DateFormat = "yyyy-MM-dd";

    public static bool IsBlank(string? value) => string.IsNullOrWhiteSpace(value);

    public static bool TryParseDate(string? value, out DateOnly date)
        => DateOnly.TryParseExact(value?.Trim(), DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    public static bool TryParseEntityType(string? value, out string entityType)
    {
        entityType = AuditEntityTypes.All.FirstOrDefault(
            t => string.Equals(t, value?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
        return entityType.Length > 0;
    }

    public static bool TryParseInt(string? value, out int number)
        => int.TryParse(value?.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out number);

    public static int PageOrDefault(string? value) => IsBlank(value) ? 1 : int.Parse(value!.Trim(), CultureInfo.InvariantCulture);

    public static int PageSizeOrDefault(string? value)
        => IsBlank(value) ? DefaultPageSize : int.Parse(value!.Trim(), CultureInfo.InvariantCulture);
}

internal sealed class ListAuditEntriesQueryValidator : AbstractValidator<ListAuditEntriesQuery>
{
    public ListAuditEntriesQueryValidator()
    {
        RuleFor(x => x.UserId)
            .Must(v => AuditQueryParsing.IsBlank(v) || Guid.TryParse(v, out _))
            .OverridePropertyName("userId")
            .WithMessage("userId debe ser un Guid válido.");

        RuleFor(x => x.EntityId)
            .Must(v => AuditQueryParsing.IsBlank(v) || Guid.TryParse(v, out _))
            .OverridePropertyName("entityId")
            .WithMessage("entityId debe ser un Guid válido.");

        RuleFor(x => x.EntityType)
            .Must(v => AuditQueryParsing.IsBlank(v) || AuditQueryParsing.TryParseEntityType(v, out _))
            .OverridePropertyName("entityType")
            .WithMessage($"entityType debe ser uno de: {string.Join(", ", AuditEntityTypes.All)}.");

        RuleFor(x => x.Action)
            .Must(v => AuditQueryParsing.IsBlank(v) || v!.Trim().Length <= AuditEntry.ActionMaxLength)
            .OverridePropertyName("action")
            .WithMessage($"action no puede exceder los {AuditEntry.ActionMaxLength} caracteres.");

        RuleFor(x => x.From)
            .Must(v => AuditQueryParsing.IsBlank(v) || AuditQueryParsing.TryParseDate(v, out _))
            .OverridePropertyName("from")
            .WithMessage("from debe tener el formato yyyy-MM-dd.");

        RuleFor(x => x.To)
            .Must(v => AuditQueryParsing.IsBlank(v) || AuditQueryParsing.TryParseDate(v, out _))
            .OverridePropertyName("to")
            .WithMessage("to debe tener el formato yyyy-MM-dd.");

        RuleFor(x => x)
            .Must(x => !AuditQueryParsing.TryParseDate(x.From, out var from)
                       || !AuditQueryParsing.TryParseDate(x.To, out var to)
                       || from <= to)
            .OverridePropertyName("from")
            .WithMessage("from no puede ser posterior a to.");

        RuleFor(x => x.Page)
            .Must(v => AuditQueryParsing.IsBlank(v) || (AuditQueryParsing.TryParseInt(v, out var n) && n >= 1))
            .OverridePropertyName("page")
            .WithMessage("La página debe ser 1 o mayor.");

        RuleFor(x => x.PageSize)
            .Must(v => AuditQueryParsing.IsBlank(v)
                       || (AuditQueryParsing.TryParseInt(v, out var n) && n is >= 1 and <= AuditQueryParsing.MaxPageSize))
            .OverridePropertyName("pageSize")
            .WithMessage($"El tamaño de página debe estar entre 1 y {AuditQueryParsing.MaxPageSize}.");
    }
}

internal sealed class ListAuditEntriesQueryHandler(IAuditReadStore reader)
    : IRequestHandler<ListAuditEntriesQuery, PagedResult<AuditEntryDTO>>
{
    public Task<PagedResult<AuditEntryDTO>> Handle(ListAuditEntriesQuery request, CancellationToken cancellationToken)
    {
        // El validador ya rechazó lo inválido (400): aquí solo se convierte.
        Guid? actorId = Guid.TryParse(request.UserId, out var actor) ? actor : null;
        string? entityId = Guid.TryParse(request.EntityId, out var entity) ? entity.ToString() : null;
        string? entityType = AuditQueryParsing.TryParseEntityType(request.EntityType, out var type) ? type : null;
        string? action = AuditQueryParsing.IsBlank(request.Action) ? null : request.Action!.Trim();

        // Rango inclusivo en días: [from 00:00, to + 1 día 00:00) en UTC.
        DateTime? fromUtc = AuditQueryParsing.TryParseDate(request.From, out var from)
            ? from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)
            : null;
        DateTime? toUtcExclusive = AuditQueryParsing.TryParseDate(request.To, out var to) && to < DateOnly.MaxValue
            ? to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)
            : null;

        var filter = new AuditFilter(actorId, entityType, entityId, action, fromUtc, toUtcExclusive);
        return reader.ListAsync(
            filter,
            AuditQueryParsing.PageOrDefault(request.Page),
            AuditQueryParsing.PageSizeOrDefault(request.PageSize),
            cancellationToken);
    }
}
