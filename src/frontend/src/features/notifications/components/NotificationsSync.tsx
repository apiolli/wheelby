import { useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

import { isReservationType } from "@/lib/notifications";
import { queryKeys } from "@/lib/query-keys";
import { useBellStore } from "@/stores/notifications.store";
import { useSession } from "@/stores/session.store";
import type { Notification } from "@/types/types";
import { useNotificationsPreview } from "../hooks/useNotificationsPreview";

const TITLE = "Wheelby";

// Un solo lugar, montado una vez en la raíz, reacciona al sondeo de la campana:
// - título de la pestaña "(N) Wheelby" mientras haya no leídas;
// - cuando llegan notificaciones nuevas, invalida lo que cambió (reservas, solicitudes) para que
//   la interfaz lo refleje sin recargar, y muestra como mucho un toast.
export default function NotificationsSync() {
  const userId = useSession((s) =>
    s.status === "authenticated" ? s.user?.id : undefined,
  );
  // Con otra sesión se empieza de cero: lo visto por el usuario anterior no cuenta.
  return userId ? <Sync key={userId} /> : null;
}

function Sync() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data } = useNotificationsPreview();
  // Ids ya vistos y el último contador. Se guardan todos los vistos (no solo los de la consulta
  // anterior) para que una notificación que vuelve, p. ej. al revertir un "marcar como leída"
  // fallido, no cuente como nueva.
  const seen = useRef<Set<string> | null>(null);
  const lastCount = useRef(0);
  const onInbox = pathname === "/notificaciones";

  const unread = data?.unreadCount ?? 0;
  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${TITLE}` : TITLE;
  }, [unread]);
  useEffect(
    () => () => {
      document.title = TITLE;
    },
    [],
  );

  useEffect(() => {
    if (!data) return;
    const before = lastCount.current;
    lastCount.current = data.unreadCount;
    // Primera respuesta: lo que ya estaba no es "nuevo".
    if (seen.current === null) {
      seen.current = new Set(data.items.map((n) => n.id));
      return;
    }
    const known = seen.current;
    const fresh = data.items.filter((n) => !known.has(n.id));
    fresh.forEach((n) => known.add(n.id));
    if (data.unreadCount <= before || fresh.length === 0) return;

    const added = Math.max(fresh.length, data.unreadCount - before);
    // Si llegaron más de las que caben en la vista previa, no se sabe de qué tipo son las demás:
    // se refresca todo lo que una notificación puede cambiar.
    refreshAffected(queryClient, fresh, added > fresh.length);
    queryClient.invalidateQueries({ queryKey: ["notifications", "list"] });

    // Con la campana abierta o en la bandeja, las nuevas ya están a la vista.
    if (useBellStore.getState().open > 0 || onInbox) return;
    toast(
      added === 1
        ? "Tienes 1 notificación nueva"
        : `Tienes ${added} notificaciones nuevas`,
      {
        id: "notifications-new",
        duration: 6000,
        action: { label: "Ver", onClick: () => navigate("/notificaciones") },
      },
    );
  }, [data, queryClient, navigate, onInbox]);

  return null;
}

function refreshAffected(
  queryClient: QueryClient,
  fresh: Notification[],
  everything: boolean,
) {
  const reservations = fresh.filter((n) => isReservationType(n.type));
  const has = (type: string) => fresh.some((n) => n.type === type);

  if (everything || reservations.length > 0) {
    for (const n of reservations)
      if (n.referenceId)
        queryClient.invalidateQueries({
          queryKey: queryKeys.reservation(n.referenceId),
        });
    queryClient.invalidateQueries({ queryKey: ["reservations"] });
  }
  // Aprobada o rechazada: cambia el estado de anfitrión y la verificación (sus solicitudes y los
  // permisos concedidos cuelgan de ["permissions"]), así que el menú y la reserva cambian sin recargar.
  if (
    everything ||
    has("permission.request-approved") ||
    has("permission.request-rejected")
  )
    queryClient.invalidateQueries({ queryKey: ["permissions"] });
  if (everything || has("permission.request-created"))
    queryClient.invalidateQueries({ queryKey: queryKeys.adminRequests });
}
