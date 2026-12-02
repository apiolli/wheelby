import type { NotificationPage, NotificationPreferences } from "@/types/types";
import { wheelbyApi } from "./wheelby-api";

// Bandeja interna del usuario de la sesión (los dos roles). Ninguna ruta lleva un userId: el
// dueño siempre lo decide la API con el token.

export interface NotificationQuery {
  // undefined: todas · false: no leídas · true: leídas.
  read?: boolean;
  page: number;
  pageSize: number;
}

type NotificationPageResponse = Omit<NotificationPage, "totalPages"> & {
  totalPages?: number;
};

export const listNotifications = ({
  read,
  page,
  pageSize,
}: NotificationQuery) =>
  wheelbyApi
    .get<NotificationPageResponse>("/notifications", {
      params: { read, page, pageSize },
    })
    .then(({ data }): NotificationPage => ({
      ...data,
      // El contrato no garantiza totalPages: se calcula siempre igual en el cliente.
      totalPages:
        data.pageSize > 0 ? Math.ceil(data.totalItems / data.pageSize) : 0,
    }));

// 204 e idempotente. 404 notification.not-found si no es del usuario.
export const markNotificationRead = (id: string) =>
  wheelbyApi.post(`/notifications/${id}/read`);

// RF-NOT-14: borrado permanente. 204; 409 notification.unread si no está leída; 404 si no es
// del usuario. El correo que se envió con ella no se toca.
export const deleteNotification = (id: string) =>
  wheelbyApi.delete(`/notifications/${id}`).then(() => undefined);

// Borra todas las leídas del usuario y devuelve cuántas borró (0 si no había).
export const deleteReadNotifications = () =>
  wheelbyApi
    .delete<{ deleted: number }>("/notifications/read")
    .then((r) => r.data);

export const getNotificationPreferences = () =>
  wheelbyApi
    .get<NotificationPreferences>("/notifications/preferences")
    .then((r) => r.data);

export const updateNotificationPreferences = (emailEnabled: boolean) =>
  wheelbyApi.put("/notifications/preferences", { emailEnabled });
