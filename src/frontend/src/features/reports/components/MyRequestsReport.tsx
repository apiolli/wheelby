import { cn } from "cn";

import { SectionError } from "@/components/custom/ErrorStates";
import { Loading, Skeleton } from "@/components/custom/Skeletons";
import { usePermissionReport } from "../permissions";
import PermissionMonthBars from "./PermissionMonthBars";
import PermissionTable from "./PermissionTable";
import { REPORT_RANGE } from "../range";
import RangePicker from "./RangePicker";
import ViewToggle from "./ViewToggle";
import { useChartView } from "../view";

// RF-REP-04: "Mis solicitudes" en /perfil/anfitrion. Es el mismo endpoint que el del panel; con
// el token del rol Estándar la API responde scope "own" y solo cuenta las suyas.
export default function MyRequestsReport() {
  const report = usePermissionReport();
  const { table } = useChartView();
  const data = report.data;

  return (
    <section aria-labelledby="my-requests" className="grid gap-4">
      <div>
        <h2 id="my-requests" className="text-lg font-bold tracking-tight">
          Mis solicitudes
        </h2>
        <p className="text-[14px] text-muted-foreground">
          Tus solicitudes para ser anfitrión, por mes y estado.
        </p>
      </div>
      <RangePicker config={REPORT_RANGE} compact />

      {!data ? (
        report.isError ? (
          <SectionError error={report.error} onRetry={() => report.refetch()} />
        ) : (
          <Loading label="Cargando tus solicitudes">
            <Skeleton className="h-24 rounded-2xl" />
          </Loading>
        )
      ) : (
        <div
          className={cn(
            "rounded-2xl border border-border-soft p-5 transition-opacity",
            report.isPlaceholderData && "opacity-60",
          )}
        >
          {data.total === 0 ? (
            <p className="text-[14px] text-muted-foreground">
              No has hecho solicitudes en este período.
            </p>
          ) : (
            <>
              <div className="mb-4 flex justify-end">
                <ViewToggle />
              </div>
              {table ? (
                <PermissionTable rows={data.rows} />
              ) : (
                <PermissionMonthBars rows={data.rows} />
              )}
            </>
          )}
        </div>
      )}
      <p className="text-[12.5px] text-muted-foreground">
        Solo cuenta tus solicitudes.
      </p>
    </section>
  );
}
