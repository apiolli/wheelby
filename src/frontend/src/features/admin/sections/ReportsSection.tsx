import { m } from "motion/react";
import { Link, useSearchParams } from "react-router";
import { cn } from "cn";
import { z } from "zod";

import PermissionsReport from "@/features/reports/components/PermissionsReport";
import RevenueReport from "@/features/reports/components/RevenueReport";
import { SEGMENT_SPRING } from "@/lib/motion";
import AdminHeading from "../components/AdminHeading";

const REPORTS = [
  { id: "ingresos", label: "Ingresos" },
  { id: "permisos", label: "Solicitudes de permiso" },
] as const;
type ReportId = (typeof REPORTS)[number]["id"];

const reportParam = z.enum(["ingresos", "permisos"]).catch("ingresos");

// Reportes del panel (RF-REP-01 y 02) con scope "all": el reporte elegido y el período van en la
// URL (?reporte=permisos&desde=&hasta=).
export default function ReportsSection() {
  const [params] = useSearchParams();
  const current: ReportId = reportParam.parse(params.get("reporte"));

  // Al cambiar de reporte se conserva el período.
  const hrefFor = (id: ReportId) => {
    const next = new URLSearchParams(params);
    if (id === "ingresos") next.delete("reporte");
    else next.set("reporte", id);
    const search = next.toString();
    return search ? `?${search}` : "/admin/reportes";
  };

  return (
    <>
      <AdminHeading
        title="Reportes"
        description="Ingresos por vehículo y solicitudes de permiso de todo el marketplace."
      />
      <nav
        aria-label="Reportes"
        className="mb-6 inline-flex w-fit max-w-full overflow-x-auto rounded-full bg-background p-1 shadow-xs"
      >
        {REPORTS.map(({ id, label }) => {
          const active = id === current;
          return (
            <Link
              key={id}
              to={hrefFor(id)}
              replace
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative h-10 shrink-0 rounded-full px-4 text-[13.5px] leading-10 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active && (
                <m.span
                  layoutId="admin-reports-tab"
                  aria-hidden="true"
                  transition={SEGMENT_SPRING}
                  className="absolute inset-0 rounded-full bg-primary"
                />
              )}
              <span className="relative">{label}</span>
            </Link>
          );
        })}
      </nav>
      {/* El Administrador no tiene acceso a /vehicles (403): sin enlace al vehículo. */}
      {current === "ingresos" ? (
        <RevenueReport linkToVehicle={false} />
      ) : (
        <PermissionsReport />
      )}
    </>
  );
}
