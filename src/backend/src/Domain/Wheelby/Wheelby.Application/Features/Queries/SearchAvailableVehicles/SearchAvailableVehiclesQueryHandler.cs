using AccessControl.Contracts;
using MediatR;
using Microsoft.Extensions.Logging;
using SharedKernel.Exceptions;
using Wheelby.Application.Abstractions;
using Wheelby.Application.Common;
using Wheelby.Application.DTOs;
using Wheelby.Domain.Errors;
using Wheelby.Domain.Locations;

namespace Wheelby.Application.Features.SearchAvailableVehicles;

internal sealed class SearchAvailableVehiclesQueryHandler(
    IVehicleReadStore vehicleReadStore,
    ICurrentUser currentUser,
    IExchangeRateProvider exchangeRates,
    ILogger<SearchAvailableVehiclesQueryHandler> logger)
    : IRequestHandler<SearchAvailableVehiclesQuery, PagedResult<VehicleSummaryDTO>>
{
    public const string BaseCurrency = "DOP";

    public async Task<PagedResult<VehicleSummaryDTO>> Handle(
        SearchAvailableVehiclesQuery query,
        CancellationToken cancellationToken)
    {
        var page = await vehicleReadStore.SearchAvailableAsync(
            query.From,
            query.To,
            currentUser.Id,
            // RF-CAT-04: se busca por el nombre oficial ("santiago" → Santiago de los Caballeros).
            DominicanMunicipalities.TryResolve(query.City, out var municipality)
                ? municipality.Name
                : string.IsNullOrWhiteSpace(query.City) ? null : query.City.Trim(),
            query.Type,
            query.Page,
            query.PageSize,
            cancellationToken);

        // Sin moneda, o en DOP, la búsqueda nunca depende del servicio externo.
        if (query.Currency is null || query.Currency == BaseCurrency)
            return page;

        // Una sola consulta de la tasa para toda la página (el proveedor la cachea).
        // - Sin clave, o con una clave que el servicio rechaza: rechazo controlado, 503 con
        //   code (exchange-rate.missing-key o exchange-rate.rejected-key). Es un problema de
        //   configuración y repetir no lo arregla.
        // - Servicio caído, lento o sin cuota: la búsqueda no falla; responde en DOP con los
        //   campos de conversión en null (la causa queda en el log).
        // - Moneda no soportada: 400.
        decimal rate;
        try
        {
            rate = await exchangeRates.GetRateAsync(BaseCurrency, query.Currency, cancellationToken);
        }
        catch (ServiceUnavailableException ex) when (!IsKeyProblem(ex))
        {
            logger.LogWarning("Exchange rate unavailable, answering in {Currency}: {Reason}", BaseCurrency, ex.Message);
            return page;
        }

        var converted = page.Items
            .Select(v => v with
            {
                ConvertedPricePerDay = Math.Round(v.PricePerDay * rate, 2),
                ConvertedCurrency = query.Currency,
                ExchangeRate = rate
            })
            .ToList();

        return page with { Items = converted };
    }

    private static bool IsKeyProblem(ServiceUnavailableException ex) =>
        ex.Code is WheelbyErrorCodes.ExchangeRateMissingKey or WheelbyErrorCodes.ExchangeRateRejectedKey;
}
