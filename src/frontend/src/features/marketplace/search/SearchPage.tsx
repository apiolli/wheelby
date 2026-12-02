import { useState } from "react";
import type { InfiniteData } from "@tanstack/react-query";
import { m } from "motion/react";
import { Info, LoaderCircle } from "lucide-react";
import { useSearchParams } from "react-router";

import { toApiError } from "@/api/errors";
import EmptyState from "@/components/custom/EmptyState";
import { SectionError } from "@/components/custom/ErrorStates";
import { Skeleton, VehicleGridSkeleton } from "@/components/custom/Skeletons";
import { CarIllustration } from "@/components/custom/Illustrations";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import VehicleCard from "@/features/marketplace/catalog/components/VehicleCard";
import { formatRangeWords } from "@/lib/format";
import { ENTER, STAGGER_LIST } from "@/lib/motion";
import { vehicleNoun } from "@/lib/labels";
import { vehicleTypeSlug, type Currency } from "@/lib/schemas";
import type { PagedResult, Vehicle, VehicleType } from "@/types/types";
import FilterRow from "./components/FilterRow";
import { useCityParam } from "./useCityParam";
import { useCurrencyFallback } from "./useCurrencyFallback";
import TypeBar from "./components/TypeBar";
import { readSearch, vehicleHref } from "./params";
import { useVehicleSearch } from "./useVehicleSearch";

export const RESULTS_GRID =
  "grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4";

// Resultados de búsqueda: vehículos libres en las fechas de la URL. Filtros en la URL
// (?desde=&hasta=&moneda=&tipo=) para poder enlazar y volver atrás. Cambiar un filtro cambia la
// consulta, así que los resultados vuelven a empezar desde la primera página.
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const search = readSearch(params);
  const results = useVehicleSearch(search);
  // Sin clave de la API externa: vuelve a DOP con un aviso en vez de un error de sección.
  const currencyBlocked = useCurrencyFallback(results.error, search.currency);
  // Un municipio que no existe: se quita de la URL con un aviso en vez de un error de sección.
  const cityRejected = useCityParam(search.city, results.error);
  const [datesOpen, setDatesOpen] = useState(false);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value === null) next.delete(key);
      else next.set(key, value);
    setParams(next);
  };
  const setCurrency = (c: Currency) =>
    update({ moneda: c === "DOP" ? null : c });
  const setType = (type: VehicleType | undefined) =>
    update({ tipo: type ? vehicleTypeSlug(type) : null });
  const setCity = (city: string | undefined) =>
    update({ ciudad: city ?? null });
  const clearAll = () =>
    update({
      desde: null,
      hasta: null,
      moneda: null,
      tipo: null,
      ciudad: null,
    });
  const filtered = Boolean(search.type || search.city);

  // Un 400 por tipo o ciudad deja a la vista el último catálogo bueno, con el mensaje del
  // servidor (fields) sobre la lista.
  const apiError = results.isError ? toApiError(results.error) : null;
  const badRequest = apiError?.status === 400;
  const [lastGood, setLastGood] = useState<
    InfiniteData<PagedResult<Vehicle>> | undefined
  >(undefined);
  if (results.data && !results.isPlaceholderData && results.data !== lastGood)
    setLastGood(results.data);
  const fallback = badRequest ? lastGood : undefined;
  const items = fallback
    ? fallback.pages.flatMap((p) => p.items)
    : results.items;
  const total = fallback ? (fallback.pages[0]?.totalItems ?? 0) : results.total;
  const fieldMessages = badRequest
    ? [
        apiError!.fields.type,
        cityRejected ? undefined : apiError!.fields.city,
      ].filter(Boolean)
    : [];
  // La ciudad como la escribió el anfitrión, si los resultados la traen.
  const cityName =
    search.city &&
    (items.find((v) => v.city?.toLowerCase() === search.city!.toLowerCase())
      ?.city ??
      search.city);

  const range = formatRangeWords(search.from, search.to);

  return (
    <main className="px-gutter pt-6 pb-14">
      <m.header {...ENTER} className="mb-6 grid gap-4">
        <h1 className="sr-only">Resultados de búsqueda</h1>
        <TypeBar value={search.type} onChange={setType} />
        <FilterRow
          search={search}
          onDates={(r) => update({ desde: r.from, hasta: r.to })}
          onClearDates={() => update({ desde: null, hasta: null })}
          onCurrency={setCurrency}
          datesOpen={datesOpen}
          onDatesOpenChange={setDatesOpen}
          onType={setType}
          onCity={setCity}
          onClearAll={clearAll}
        />
        <p className="text-[15px] font-semibold" aria-live="polite">
          {results.isPending ? (
            <Skeleton className="inline-block h-4 w-64 rounded-full align-middle" />
          ) : results.isError && !fallback ? null : (
            <>
              {total} {vehicleNoun(search.type, total)}{" "}
              {total === 1 ? "disponible" : "disponibles"}
              {cityName && ` en ${cityName}`} {range}
              {!search.hasDates && (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · próximos días
                </span>
              )}
            </>
          )}
        </p>
        {fieldMessages.length > 0 && (
          <Alert variant="destructive" className="max-w-160">
            <Info />
            <AlertDescription>{fieldMessages.join(" ")}</AlertDescription>
          </Alert>
        )}
        {results.conversionFailed && (
          <m.div {...ENTER}>
            <Alert variant="highlight" className="max-w-160">
              <Info />
              <AlertDescription>
                Ahora no podemos convertir a {search.currency}. Mostramos los
                precios en DOP, que es como se cobra.
              </AlertDescription>
            </Alert>
          </m.div>
        )}
      </m.header>

      {results.isPending || currencyBlocked || cityRejected ? (
        <VehicleGridSkeleton className={RESULTS_GRID} />
      ) : results.isError && !fallback ? (
        <SectionError
          error={results.error}
          onRetry={() => results.refetch()}
          className="max-w-160"
        />
      ) : items.length === 0 && filtered ? (
        <EmptyState
          illustration={<CarIllustration className="w-37.5" />}
          title="No hay vehículos con esos filtros."
          text="Quita un filtro o prueba con otras fechas."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {search.city && (
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setCity(undefined)}
                >
                  Quitar ciudad
                </Button>
              )}
              {search.type && (
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setType(undefined)}
                >
                  Quitar tipo
                </Button>
              )}
            </div>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          illustration={<CarIllustration className="w-37.5" />}
          title="No hay vehículos disponibles en esas fechas."
          text="Prueba con otro rango: los anfitriones publican vehículos nuevos a menudo."
          action={
            <Button
              size="lg"
              className="rounded-full"
              onClick={() => setDatesOpen(true)}
            >
              Cambiar fechas
            </Button>
          }
        />
      ) : (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: results.isPlaceholderData ? 0.6 : 1 }}
          transition={{ duration: 0.25 }}
        >
          <m.ul
            key={`${search.from}-${search.to}-${search.currency}-${search.type}-${search.city}`}
            {...STAGGER_LIST}
            className={RESULTS_GRID}
          >
            {items.map((v) => (
              <VehicleCard
                key={v.id}
                vehicle={v}
                to={vehicleHref(v.id, search)}
                days={search.hasDates ? search.days : undefined}
              />
            ))}
          </m.ul>
          {results.hasNextPage && !fallback && (
            <div className="mt-12 flex flex-col items-center gap-2">
              <p className="text-[13px] text-muted-foreground">
                Mostrando {items.length} de {total}
              </p>
              <Button
                variant="outline"
                size="lg"
                className="min-w-44 rounded-full"
                disabled={results.isFetchingNextPage}
                aria-busy={results.isFetchingNextPage}
                onClick={() => results.fetchNextPage()}
              >
                {results.isFetchingNextPage ? (
                  <LoaderCircle
                    className="animate-spin"
                    aria-label="Cargando"
                  />
                ) : (
                  "Cargar más"
                )}
              </Button>
            </div>
          )}
        </m.div>
      )}
    </main>
  );
}
