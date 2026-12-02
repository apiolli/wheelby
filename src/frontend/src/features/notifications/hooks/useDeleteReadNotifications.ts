import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deleteReadNotifications } from "@/api/notifications.api";
import { queryKeys } from "@/lib/query-keys";
import { showToast } from "@/stores/session.store";

// RF-NOT-14: "Eliminar leídas". No es optimista: se confirma antes (ConfirmAction), y si falla,
// ConfirmAction muestra el error y deja el diálogo abierto.
export function useDeleteReadNotifications() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteReadNotifications,
    onSuccess: ({ deleted }) =>
      showToast(
        deleted === 1
          ? "Se eliminó 1 notificación"
          : `Se eliminaron ${deleted} notificaciones`,
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll }),
  });
}
