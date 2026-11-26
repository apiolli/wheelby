import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Link } from "react-router";

import { errorMessage } from "@/api/errors";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from "@/api/notifications.api";
import { SectionError } from "@/components/custom/ErrorStates";
import SectionHeading from "@/components/custom/SectionHeading";
import { Skeleton } from "@/components/custom/Skeletons";
import { Switch } from "@/components/ui/switch";
import { queryKeys } from "@/lib/query-keys";
import { showToast } from "@/stores/session.store";
import type { NotificationPreferences } from "@/types/types";

// RF-NOT-07: cada usuario decide si sus notificaciones también le llegan por correo. La bandeja
// interna no se apaga, y los correos de cuenta no dependen de esta preferencia.
export default function NotificationsSection() {
  const queryClient = useQueryClient();
  const switchId = useId();
  const key = queryKeys.notificationPreferences;

  const preferences = useQuery({
    queryKey: key,
    queryFn: getNotificationPreferences,
  });

  // Optimista: el interruptor cambia al instante y vuelve atrás si la API falla.
  const update = useMutation({
    mutationFn: (emailEnabled: boolean) =>
      updateNotificationPreferences(emailEnabled),
    onMutate: async (emailEnabled) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<NotificationPreferences>(key);
      queryClient.setQueryData<NotificationPreferences>(key, { emailEnabled });
      return { previous };
    },
    onSuccess: (_, emailEnabled) =>
      showToast(
        emailEnabled
          ? "Te enviaremos también un correo con cada notificación"
          : "Dejaremos de enviarte tus notificaciones por correo",
      ),
    onError: (error, _, context) => {
      queryClient.setQueryData(key, context?.previous);
      showToast(errorMessage(error));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return (
    <>
      <SectionHeading
        title="Correo y avisos"
        description="Elige cómo te avisamos de lo que pasa con tus reservas y solicitudes."
      />

      {preferences.isError ? (
        <SectionError
          error={preferences.error}
          onRetry={() => preferences.refetch()}
        />
      ) : (
        <section className="rounded-2xl border border-border-soft p-5 md:p-6">
          <div className="flex items-start gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
              <Mail className="size-5" strokeWidth={1.7} />
            </span>
            <div className="min-w-0 flex-1">
              <label
                id={`${switchId}-label`}
                htmlFor={switchId}
                className="block text-[15px] font-semibold"
              >
                Recibir también por correo
              </label>
              <p className="mt-0.5 text-[13.5px] text-muted-foreground">
                Un correo por cada notificación, además del aviso en la{" "}
                <Link
                  to="/notificaciones"
                  className="font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  bandeja
                </Link>
                .
              </p>
            </div>
            {preferences.isPending ? (
              <Skeleton className="mt-1 h-6 w-10.5 rounded-full" />
            ) : (
              <Switch
                id={switchId}
                aria-labelledby={`${switchId}-label`}
                className="mt-1"
                checked={preferences.data.emailEnabled}
                onCheckedChange={(checked) => update.mutate(checked)}
                aria-busy={update.isPending}
              />
            )}
          </div>
        </section>
      )}

      <p className="mt-4 max-w-150 text-[13.5px] text-muted-foreground">
        Siempre verás tus notificaciones aquí. Los correos de tu cuenta
        (activación y recuperación de contraseña) se envían siempre.
      </p>
    </>
  );
}
