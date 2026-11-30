using Audit.Application.Features.ListAuditEntries;

namespace Audit.Test.Application;

// RD-07: los filtros inválidos se rechazan con 400 por campo. El ValidationBehavior lanza
// ValidationException con estos errores y GlobalExceptionHandler responde 400 problem+json.
public sealed class ListAuditEntriesValidatorTests
{
    public static TheoryData<ListAuditEntriesQuery, string> Invalidos => new()
    {
        { new ListAuditEntriesQuery(EntityType: "Vehicle"), "entityType" },
        { new ListAuditEntriesQuery(UserId: "no-es-guid"), "userId" },
        { new ListAuditEntriesQuery(EntityId: "123"), "entityId" },
        { new ListAuditEntriesQuery(From: "01/12/2026"), "from" },
        { new ListAuditEntriesQuery(To: "2026-13-01"), "to" },
        { new ListAuditEntriesQuery(From: "2026-12-05", To: "2026-12-01"), "from" },
        { new ListAuditEntriesQuery(Page: "0"), "page" },
        { new ListAuditEntriesQuery(Page: "uno"), "page" },
        { new ListAuditEntriesQuery(PageSize: "101"), "pageSize" },
        { new ListAuditEntriesQuery(PageSize: "0"), "pageSize" },
        { new ListAuditEntriesQuery(Action: new string('a', 101)), "action" },
    };

    [Theory]
    [MemberData(nameof(Invalidos))]
    public async Task RD_07_filtros_invalidos_responden_400(ListAuditEntriesQuery query, string campo)
    {
        // Arrange
        var validator = new ListAuditEntriesQueryValidator();

        // Act
        var result = await validator.ValidateAsync(query);

        // Assert
        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == campo);
    }

    [Fact]
    public async Task RD_07_sin_filtros_es_valido()
    {
        // Arrange
        var validator = new ListAuditEntriesQueryValidator();

        // Act
        var result = await validator.ValidateAsync(new ListAuditEntriesQuery());

        // Assert
        Assert.True(result.IsValid);
    }

    [Fact]
    public async Task RD_07_todos_los_filtros_validos_y_un_solo_dia_es_valido()
    {
        // Arrange
        var validator = new ListAuditEntriesQueryValidator();
        var query = new ListAuditEntriesQuery(
            "11111111-1111-1111-1111-111111111111", "PermissionRequest", "22222222-2222-2222-2222-222222222222",
            "permission.request-approved", "2026-12-01", "2026-12-01", "1", "100");

        // Act
        var result = await validator.ValidateAsync(query);

        // Assert
        Assert.True(result.IsValid);
    }
}
