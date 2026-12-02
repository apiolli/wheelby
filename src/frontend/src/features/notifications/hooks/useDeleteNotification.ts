import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deleteNotification } from "@/api/notifications.api";
import { errorMessage } from "@/api/errors";
import { queryKeys } from "@/lib/query-keys";
import { showToast } from "@/stores/session.store";
import type { NotificationPage } from "@/types/types";

// Solo las listas de la bandeja: la vista previa de la campana tiene solo no leídas, y solo
// las leídas se pueden eliminar.
const LISTS = { queryKey: ["notifications", "list"] };

// RF-NOT-14: eliminar una leída, optimista. Sale de cada página cacheada antes de que responda
// la API; si falla, vuelve a aparecer y se muestra el error.
export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteNotification,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries(LISTS);
      const snapshot = queryClient.getQueriesData<NotificationPage>(LISTS);
      queryClient.setQueriesData<NotificationPage>(LISTS, (page) => {
        if (!page) return page;
        const items = page.items.filter((n) => n.id !== id);
        if (items.length === page.items.length) return page;
        return {
          ...page,
          items,
          totalItems: Math.max(0, page.totalItems - 1),
        };
      });
      return { snapshot };
    },
    onError: (error, _id, context) => {
      for (const [key, page] of context?.snapshot ?? [])
        queryClient.setQueryData(key, page);
      showToast(errorMessage(error));
    },
    onSuccess: () => showToast("Notificación eliminada"),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll }),
  });
}
