import { m } from "motion/react";
import { Info } from "lucide-react";
import { useSearchParams } from "react-router";

import EmptyState from "@/components/custom/EmptyState";
import { SectionError } from "@/components/custom/ErrorStates";
import { VehicleGridSkeleton } from "@/components/custom/Skeletons";
import { CarIllustration } from "@/components/custom/Illustrations";
import Pagination from "@/components/custom/Pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDateRange } from "@/lib/format";
import { ENTER, STAGGER_LIST } from "@/lib/motion";
import { vehicleNoun } from "@/lib/labels";
import {
  daysBetween,
  parseCatalogParams,
  vehicleTypeSlug,
} from "@/lib/schemas";
import type { VehicleType } from "@/types/types";
import TypeBar from "../search/components/TypeBar";
import { vehicleHref } from "../search/params";
import { useCityParam } from "../search/useCityParam";
import { useCurrencyFallback } from "../search/useCurrencyFallback";
import TrustSection from "./components/TrustSection";
import VehicleCard from "./components/VehicleCard";
import { useAvailableVehicles } from "./hooks/useAvailableVehicles";

const GRID =
  "grid grid-cols-1 gap-x-5 gap-y-8 min-[480px]:grid-cols-2 min-[780px]:grid-cols-3 min-[1024px]:grid-cols-4 min-[1440px]:grid-cols-5 min-[1680px]:grid-cols-6";

// Catálogo: vehículos libres en las fechas de la URL (?desde=&hasta=&moneda=&tipo=&ciudad=&pagina=).
// Cada tarjeta abre la ficha del vehículo con la misma búsqueda.
export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const search = parseCatalogParams(params);
  const { data, isPending, isError, error, isPlaceholderData, refetch } =
    useAvailableVehicles(search);
  const linkSearch = { ...search, hasDates: search.custom };
  // Sin clave de la API externa: vuelve a DOP con un aviso en vez de un error de sección.
  const currencyBlocked = useCurrencyFallback(error, search.currency);
  // Un municipio que no existe: se quita de la URL con un aviso en vez de un error de sección.
  const cityRejected = useCityParam(search.city, error);

  // Cambiar un filtro vuelve a la página 1.
  const setFilter = (key: "tipo" | "ciudad", value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("pagina");
    setParams(next);
  };
  const setType = (type: VehicleType | undefined) =>
    setFilter("tipo", type ? vehicleTypeSlug(type) : null);

  // Se pidió otra moneda y ningún precio vino convertido: la tasa no estuvo disponible.
  const conversionFailed =
    search.currency !== "DOP" &&
    (data?.items.length ?? 0) > 0 &&
    data!.items.every((v) => v.convertedPricePerDay === null);

  return (
    <main className="px-gutter pt-6 pb-10">
      <TypeBar value={search.type} onChange={setType} className="mb-6" />
      <m.header
        {...ENTER}
        className="mb-6 flex flex-wrap items-end justify-between gap-3"
      >
        <div>
          <h1 className="text-[22px] leading-tight font-bold tracking-tight md:text-[26px]">
            Vehículos disponibles
          </h1>
          <p className="mt-1 text-[14.5px] text-muted-foreground">
            {search.custom ? "Libres del " : "Libres los próximos días: "}
            {formatDateRange(search.from, search.to)}
            {search.currency !== "DOP" && ` · Precios en ${search.currency}`}
            {search.city && ` · En ${search.city}`}
          </p>
        </div>
        {data && (
          <p className="text-[13.5px] text-muted-foreground" aria-live="polite">
            {data.totalItems} {vehicleNoun(search.type, data.totalItems)}
          </p>
        )}
      </m.header>

      {isPending || currencyBlocked || cityRejected ? (
        <VehicleGridSkeleton className={GRID} />
      ) : isError ? (
        <SectionError
          error={error}
          onRetry={() => refetch()}
          className="max-w-160"
        />
      ) : data.items.length === 0 && (search.type || search.city) ? (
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
                  onClick={() => setFilter("ciudad", null)}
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
      ) : data.items.length === 0 ? (
        <EmptyState
          illustration={<CarIllustration className="w-37.5" />}
          title="No hay vehículos libres en esas fechas"
          text="Prueba con otras fechas: los anfitriones publican vehículos nuevos a menudo."
        />
      ) : (
        <>
          {conversionFailed && (
            <Alert variant="highlight" className="mb-6 max-w-160">
              <Info />
              <AlertDescription>
                Ahora no podemos convertir a {search.currency}. Mostramos los
                precios en DOP, que es como se cobra.
              </AlertDescription>
            </Alert>
          )}
          <m.ul
            key={`${search.from}-${search.to}-${search.currency}-${search.type}-${search.city}-${search.page}`}
            {...STAGGER_LIST}
            className={GRID}
            style={{ opacity: isPlaceholderData ? 0.6 : 1 }}
          >
            {data.items.map((v) => (
              <VehicleCard
                key={v.id}
                vehicle={v}
                to={vehicleHref(v.id, linkSearch)}
                days={
                  search.custom
                    ? daysBetween(search.from, search.to)
                    : undefined
                }
              />
            ))}
          </m.ul>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            className="mt-10"
          />
        </>
      )}

      <TrustSection />
    </main>
  );
}
