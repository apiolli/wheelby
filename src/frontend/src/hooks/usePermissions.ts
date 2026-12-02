import { useQuery } from "@tanstack/react-query";

import {
  getMyPermissions,
  getPermissionCatalog,
  listMyRequests,
} from "@/api/wheelby.api";
import { latestRequest, RESERVE_VEHICLE } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";

// Permisos concedidos del usuario de la sesión (GET /permissions/mine).
export function useMyPermissions() {
  return useQuery({
    queryKey: queryKeys.myPermissions,
    queryFn: getMyPermissions,
    staleTime: 30_000,
  });
}

// Cuenta verificada: undefined mientras carga.
export function useIsVerified() {
  const permissions = useMyPermissions();
  return {
    ...permissions,
    verified: permissions.data?.includes(RESERVE_VEHICLE),
  };
}

// La definición de un permiso del catálogo: requisitos, documentos y términos.
export function usePermissionDefinition(code: string) {
  const catalog = useQuery({
    queryKey: queryKeys.permissionCatalog,
    queryFn: getPermissionCatalog,
    staleTime: Infinity,
  });
  return { ...catalog, definition: catalog.data?.find((d) => d.code === code) };
}

// La última solicitud de un permiso del usuario (misma clave que useHostStatus).
export function useLatestRequest(code: string) {
  const requests = useQuery({
    queryKey: queryKeys.myRequests,
    queryFn: () => listMyRequests(1, 100),
    staleTime: 30_000,
  });
  return {
    ...requests,
    request: requests.data
      ? latestRequest(requests.data.items, code)
      : undefined,
  };
}
