import type { PermissionRequest } from "@/types/types";

// Códigos del catálogo de permisos del backend.
export const PUBLISH_VEHICLE = "wheelby.publish-vehicle";
// Cuenta verificada (cédula y licencia): hace falta para reservar y para pedir ser anfitrión.
export const RESERVE_VEHICLE = "wheelby.reserve-vehicle";

export const PERMISSION_LABEL: Record<string, string> = {
  [PUBLISH_VEHICLE]: "Ser anfitrión (publicar vehículos)",
  [RESERVE_VEHICLE]: "Verificación de cuenta",
  "core.demo-action": "Acción de demostración",
};

export const permissionLabel = (code: string) => PERMISSION_LABEL[code] ?? code;

export type HostStatus = "none" | "pending" | "verified" | "rejected";

// La última solicitud de un permiso (la más reciente manda).
export function latestRequest(requests: PermissionRequest[], code: string) {
  return requests
    .filter((r) => r.permissionCode === code)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

// El estado de anfitrión sale de la última solicitud del permiso para publicar.
export const latestHostRequest = (requests: PermissionRequest[]) =>
  latestRequest(requests, PUBLISH_VEHICLE);

export function hostStatus(request: PermissionRequest | undefined): HostStatus {
  if (!request) return "none";
  if (request.status === "Pending") return "pending";
  if (request.status === "Rejected") return "rejected";
  return "verified";
}
