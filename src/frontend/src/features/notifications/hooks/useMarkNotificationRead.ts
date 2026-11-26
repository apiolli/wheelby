import { useMutation, useQueryClient, type Query } from "@tanstack/react-query";

import { markNotificationRead } from "@/api/notifications.api";
import { ERROR_CODES, errorCode, errorMessage } from "@/api/errors";
import { queryKeys } from "@/lib/query-keys";
import { showToast } from "@/stores/session.store";
import type { Notification, NotificationPage } from "@/types/types";

// Las páginas de la bandeja (vista previa y listas); la preferencia cuelga de la misma clave
// pero no es una página.
const isInboxPage = (query: Query) => query.queryKey[1] !== "preferences";

// Solo contienen no leídas: al marcar una, sale de la lista.
const isUnreadOnly = (key: readonly unknown[]) =>
  key[1] === "preview" || (key[1] === "list" && key[2] === "no-leidas");

function applyRead(
  page: NotificationPage,
  key: readonly unknown[],
  id: string,
  readAt: string,
): NotificationPage {
  const unreadCount = Math.max(0, page.unreadCount - 1);
  if (isUnreadOnly(key)) {
    const items = page.items.filter((n) => n.id !== id);
    const removed = page.items.length - items.length;
    return {
      ...page,
      items,
      unreadCount,
      totalItems: Math.max(0, page.totalItems - removed),
    };
  }
  return {
    ...page,
    unreadCount,
    items: page.items.map((n) =>
      n.id === id ? { ...n, isRead: true, readAt } : n,
    ),
  };
}

// RF-NOT-05: marcar como leída, optimista. Resta 1 al contador y la quita de la vista previa (y
// de "No leídas") antes de que responda la API. Si falla, se revierte, se vuelve a consultar y
// se muestra el error; un 404 (ya no existe o no es tuya) solo vuelve a consultar.
// Los callbacks viven en la mutación, así que terminan aunque la fila ya no esté montada porque
// se navegó a su destino.
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (n: Notification) => markNotificationRead(n.id),
    onMutate: async (n) => {
      const filters = {
        queryKey: queryKeys.notificationsAll,
        predicate: isInboxPage,
      };
      await queryClient.cancelQueries(filters);
      const snapshot = queryClient.getQueriesData<NotificationPage>(filters);
      const readAt = new Date().toISOString();
      for (const [key, page] of snapshot)
        if (page)
          queryClient.setQueryData<NotificationPage>(
            key,
            applyRead(page, key, n.id, readAt),
          );
      return { snapshot };
    },
    onError: (error, _n, context) => {
      for (const [key, page] of context?.snapshot ?? [])
        queryClient.setQueryData(key, page);
      if (errorCode(error) !== ERROR_CODES.notificationNotFound)
        showToast(errorMessage(error));
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsAll,
        predicate: isInboxPage,
      }),
  });
}
