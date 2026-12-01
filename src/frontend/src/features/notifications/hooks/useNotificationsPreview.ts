import { useQuery } from "@tanstack/react-query";

import { listNotifications } from "@/api/notifications.api";
import { useOnline } from "@/hooks/useOnline";
import { queryKeys } from "@/lib/query-keys";
import { useSession } from "@/stores/session.store";

// Sondeo cada 30 s: la API no tiene tiempo real.
export const POLL_MS = 30_000;
export const PREVIEW_SIZE = 5;

// Vista previa de la campana: las 5 últimas no leídas y el total de no leídas (unreadCount).
// - Solo con sesión confirmada y con red: con OfflineBanner visible el sondeo se pausa.
// - No sondea con la pestaña en segundo plano; al volver a ella, consulta enseguida.
// - Un fallo es silencioso: TanStack conserva el último dato y aquí nadie muestra un toast.
export function useNotificationsPreview() {
  const authenticated = useSession((s) => s.status === "authenticated");
  const online = useOnline();
  const enabled = authenticated && online;

  return useQuery({
    queryKey: queryKeys.notificationsPreview,
    queryFn: () =>
      listNotifications({ read: false, page: 1, pageSize: PREVIEW_SIZE }),
    enabled,
    refetchInterval: enabled ? POLL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    // Entre dos sondeos no hace falta reintentar: el siguiente llega en 30 s.
    retry: false,
  });
}
