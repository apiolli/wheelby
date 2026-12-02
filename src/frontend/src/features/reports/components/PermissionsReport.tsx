import {
  Clock,
  CircleCheck,
  CircleX,
  KeyRound,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import EmptyState from "@/components/custom/EmptyState";
import { SectionError } from "@/components/custom/ErrorStates";
import { Loading, Skeleton } from "@/components/custom/Skeletons";
import CountUp from "@/features/admin/components/CountUp";
import { totalsByStatus, usePermissionReport } from "../permissions";
import PermissionMonthBars from "./PermissionMonthBars";
import PermissionTable from "./PermissionTable";
import { REPORT_RANGE } from "../range";
import RangePicker from "./RangePicker";
import TotalCards from "./TotalCards";
import ViewToggle from "./ViewToggle";
import { useChartView } from "../view";

const ICONS: Record<string, LucideIcon> = {
  pending: Clock,
  approved: CircleCheck,
  rejected: CircleX,
};

// Solicitudes de permiso por mes y estado (RF-REP-01): tarjetas con el total de cada estado y
// la barra segmentada por mes. Solo del panel del Administrador.
export default function PermissionsReport() {
  const report = usePermissionReport();
  const { table } = useChartView();
  const data = report.data;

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
          <Loading label="Cargando reporte">
            <div className="grid gap-6">
              <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-28 rounded-2xl" />
                ))}
              </div>
              <Skeleton className="h-48 rounded-2xl" />
            </div>
          </Loading>
        )
      ) : (
        <div
          className={cn(
            "grid gap-6 transition-opacity",
            report.isPlaceholderData && "opacity-60",
          )}
        >
          <TotalCards
            cards={totalsByStatus(data.rows).map(({ group, count }) => ({
              label: group.label,
              icon: ICONS[group.key] ?? KeyRound,
              tone: group.soft,
              value: <CountUp value={count} />,
            }))}
          />
          {data.total === 0 ? (
            <EmptyState
              illustration={
                <span className="grid size-16 place-items-center rounded-full bg-primary-soft text-primary">
                  <KeyRound className="size-7" strokeWidth={1.6} />
                </span>
              }
              title="Sin solicitudes en este período"
              text="Prueba con otro rango de fechas."
            />
          ) : (
            <section
              aria-labelledby="requests-by-month"
              className="rounded-2xl border border-border-soft bg-background p-5 md:p-6"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2
                  id="requests-by-month"
                  className="text-lg font-bold tracking-tight"
                >
                  Por mes{" "}
                  <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
                    · {data.total} en total
                  </span>
                </h2>
                <ViewToggle />
              </div>
              {table ? (
                <PermissionTable rows={data.rows} />
              ) : (
                <PermissionMonthBars rows={data.rows} />
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
