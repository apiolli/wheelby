import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarDays, ChartNoAxesColumn, Wallet } from "lucide-react";
import { Link } from "react-router";
import { cn } from "cn";

import { getVehicleRevenueReport } from "@/api/reports.api";
import AnimatedAmount from "@/components/custom/AnimatedAmount";
import EmptyState from "@/components/custom/EmptyState";
import { SectionError } from "@/components/custom/ErrorStates";
import { CarIllustration } from "@/components/custom/Illustrations";
import { Loading, Skeleton } from "@/components/custom/Skeletons";
import CountUp from "@/features/admin/components/CountUp";
import { formatPrice } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import type { VehicleRevenueReportRow } from "@/types/types";
import { REPORT_RANGE, toApiRange, useDayRange } from "../range";
import BarList from "./BarList";
import RangePicker from "./RangePicker";
import RevenueTable from "./RevenueTable";
import TotalCards from "./TotalCards";
import ViewToggle from "./ViewToggle";
import { useChartView } from "../view";

// Ingresos por vehículo (RF-REP-02). Lo usan el anfitrión (scope "own": solo sus vehículos) y
// el Administrador (scope "all"). El alcance lo decide la API; aquí no se filtra nada.
// linkToVehicle: solo el anfitrión, porque el Administrador recibe 403 en /vehicles.
export default function RevenueReport({
  linkToVehicle,
}: {
  linkToVehicle: boolean;
}) {
  const { range } = useDayRange(REPORT_RANGE);
  const api = toApiRange(range);
  const { table } = useChartView();
  const report = useQuery({
    queryKey: queryKeys.revenueReport(api.from, api.to),
    queryFn: () => getVehicleRevenueReport(api.from, api.to),
    placeholderData: keepPreviousData,
  });
  const data = report.data;
  const currency = data?.currency ?? "DOP";

  return (
    <div className="grid gap-6">
      <RangePicker config={REPORT_RANGE} />

      {!data ? (
        report.isError ? (
          <SectionError
            error={report.error}
            onRetry={() => report.refetch()}
            className="bg-background"
          />
        ) : (
          <ReportSkeleton />
        )
      ) : (
        <div
          className={cn(
            "grid gap-6 transition-opacity",
            report.isPlaceholderData && "opacity-60",
          )}
        >
          <TotalCards
            cards={[
              {
                label: `Ingresos (${currency})`,
                icon: Wallet,
                tone: "bg-primary-soft text-primary",
                value: (
                  <AnimatedAmount
                    value={data.totals.totalAmount}
                    currency={currency}
                  />
                ),
              },
              {
                label: "Días alquilados",
                icon: CalendarDays,
                tone: "bg-highlight-soft text-highlight-strong",
                value: <CountUp value={data.totals.days} />,
              },
              {
                label: "Reservas",
                icon: ChartNoAxesColumn,
                tone: "bg-success-soft text-success",
                value: <CountUp value={data.totals.reservations} />,
              },
            ]}
          />

          {data.rows.length === 0 ? (
            <EmptyState
              illustration={<CarIllustration className="w-32" />}
              title="Sin ingresos en este período"
              text="Prueba con otro rango de fechas."
            />
          ) : (
            <section
              aria-labelledby="revenue-by-vehicle"
              className="rounded-2xl border border-border-soft bg-background p-5 md:p-6"
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2
                  id="revenue-by-vehicle"
                  className="text-lg font-bold tracking-tight"
                >
                  Por vehículo
                </h2>
                <ViewToggle />
              </div>
              {table ? (
                <RevenueTable report={data} />
              ) : (
                <BarList
                  label="Ingresos por vehículo"
                  items={data.rows.map((row) => ({
                    id: row.vehicleId,
                    value: row.totalAmount,
                    valueText: formatPrice(row.totalAmount, currency),
                    label: <VehicleName row={row} linked={linkToVehicle} />,
                    details: (
                      <>
                        {row.reservations}{" "}
                        {row.reservations === 1 ? "reserva" : "reservas"} ·{" "}
                        {row.days} {row.days === 1 ? "día" : "días"} · promedio{" "}
                        {formatPrice(row.averageAmount, currency)}
                      </>
                    ),
                  }))}
                />
              )}
            </section>
          )}

          <p className="text-[13px] text-muted-foreground">
            Cuenta las reservas confirmadas, en curso y completadas que empiezan
            en el período, con el precio pactado al reservar.
          </p>
        </div>
      )}
    </div>
  );
}

function VehicleName({
  row,
  linked,
}: {
  row: VehicleRevenueReportRow;
  linked: boolean;
}) {
  const name = (
    <>
      <span className="font-semibold">
        {row.brand} {row.model}
      </span>{" "}
      <span className="text-muted-foreground">· {row.plate}</span>
    </>
  );
  if (!linked) return <span className="block truncate">{name}</span>;
  return (
    <Link
      to={`/anfitrion/vehiculos/${row.vehicleId}`}
      className="block truncate rounded underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {name}
    </Link>
  );
}

function ReportSkeleton() {
  return (
    <Loading label="Cargando reporte">
      <div className="grid gap-6">
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </Loading>
  );
}
