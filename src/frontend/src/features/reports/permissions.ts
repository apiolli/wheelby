import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { getPermissionRequestsReport } from "@/api/reports.api";
import { queryKeys } from "@/lib/query-keys";
import type { PermissionRequestsReportRow } from "@/types/types";
import { REPORT_RANGE, toApiRange, useDayRange } from "./range";

// Reporte de solicitudes de permiso (RF-REP-01 y 04): por mes y estado. El Administrador recibe
// las de todos (scope "all") y el Estándar solo las suyas ("own"): lo decide la API.
export function usePermissionReport() {
  const { range } = useDayRange(REPORT_RANGE);
  const api = toApiRange(range);
  return useQuery({
    queryKey: queryKeys.permissionReport(api.from, api.to),
    queryFn: () => getPermissionRequestsReport(api.from, api.to),
    placeholderData: keepPreviousData,
  });
}

// Cómo se muestra cada estado. Approved y Applied se ven igual que en el resto de la app
// ("Aprobada"), así que aquí se suman en un mismo grupo. Un estado nuevo se muestra tal cual,
// en gris, sin romper.
export interface StatusGroup {
  key: string;
  label: string;
  // Segmento de la barra (relleno sólido) y texto encima, con contraste suficiente.
  bar: string;
  // Fondo suave e ícono de la tarjeta.
  soft: string;
}

const GROUPS: Record<string, StatusGroup> = {
  Pending: {
    key: "pending",
    label: "Pendientes",
    bar: "bg-highlight text-highlight-foreground",
    soft: "bg-highlight-soft text-highlight-strong",
  },
  Approved: {
    key: "approved",
    label: "Aprobadas",
    bar: "bg-success text-primary-foreground",
    soft: "bg-success-soft text-success",
  },
  Rejected: {
    key: "rejected",
    label: "Rechazadas",
    bar: "bg-destructive text-primary-foreground",
    soft: "bg-destructive-soft text-destructive",
  },
};
GROUPS.Applied = GROUPS.Approved;

// Orden fijo de la leyenda y de los segmentos.
const ORDER = ["pending", "approved", "rejected"];

export function statusGroup(status: string): StatusGroup {
  return (
    GROUPS[status] ?? {
      key: status,
      label: status,
      bar: "bg-muted-foreground text-primary-foreground",
      soft: "bg-secondary text-muted-foreground",
    }
  );
}

const byOrder = (a: StatusGroup, b: StatusGroup) => {
  const ia = ORDER.indexOf(a.key);
  const ib = ORDER.indexOf(b.key);
  return (ia === -1 ? ORDER.length : ia) - (ib === -1 ? ORDER.length : ib);
};

export interface StatusCount {
  group: StatusGroup;
  count: number;
}

function sumByGroup(rows: PermissionRequestsReportRow[]): StatusCount[] {
  const map = new Map<string, StatusCount>();
  for (const row of rows) {
    const group = statusGroup(row.status);
    const entry = map.get(group.key) ?? { group, count: 0 };
    entry.count += row.count;
    map.set(group.key, entry);
  }
  return [...map.values()].sort((a, b) => byOrder(a.group, b.group));
}

// Totales del período por estado. Siempre incluye los tres estados conocidos (aunque sea 0).
export function totalsByStatus(rows: PermissionRequestsReportRow[]) {
  const sums = sumByGroup(rows);
  for (const status of ["Pending", "Approved", "Rejected"]) {
    const group = statusGroup(status);
    if (!sums.some((s) => s.group.key === group.key))
      sums.push({ group, count: 0 });
  }
  return sums.sort((a, b) => byOrder(a.group, b.group));
}

export interface MonthBreakdown {
  period: string;
  total: number;
  segments: StatusCount[];
}

// Meses en orden cronológico, solo los que trae la API (los meses sin datos no vienen).
export function byMonth(rows: PermissionRequestsReportRow[]): MonthBreakdown[] {
  const months = new Map<string, PermissionRequestsReportRow[]>();
  for (const row of rows)
    months.set(row.period, [...(months.get(row.period) ?? []), row]);
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, monthRows]) => {
      const segments = sumByGroup(monthRows);
      return {
        period,
        segments,
        total: segments.reduce((sum, s) => sum + s.count, 0),
      };
    });
}
