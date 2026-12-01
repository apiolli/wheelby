import type {
  PermissionRequestsReport,
  VehicleRevenueReport,
} from "@/types/types";
import { wheelbyApi } from "./wheelby-api";

// Reportes (los dos roles). from y to son yyyy-MM-dd en UTC y to es EXCLUSIVO: quien llama ya
// sumó un día al "hasta" que ve la persona (ver features/reports/range.ts). El alcance (scope)
// lo decide la API con el token: el cliente nunca filtra datos de otros.

export const getPermissionRequestsReport = (from: string, to: string) =>
  wheelbyApi
    .get<PermissionRequestsReport>("/reports/permission-requests", {
      params: { from, to },
    })
    .then((r) => r.data);

export const getVehicleRevenueReport = (from: string, to: string) =>
  wheelbyApi
    .get<VehicleRevenueReport>("/reports/vehicle-revenue", {
      params: { from, to },
    })
    .then((r) => r.data);
