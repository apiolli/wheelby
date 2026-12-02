import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Check, CheckCheck, Inbox, Mail, RotateCw, Trash2 } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router";
import { cn } from "cn";

import { listNotifications } from "@/api/notifications.api";
import ConfirmAction from "@/components/custom/ConfirmAction";
import EmptyState from "@/components/custom/EmptyState";
import { SectionError } from "@/components/custom/ErrorStates";
import Pagination from "@/components/custom/Pagination";
import { Loading, Skeleton } from "@/components/custom/Skeletons";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ENTER, SEGMENT_SPRING } from "@/lib/motion";
import {
  dayKey,
  dayLabel,
  formatTime,
  notificationDestination,
} from "@/lib/notifications";
import { queryKeys } from "@/lib/query-keys";
import {
  parseNotificationParams,
  type NotificationFilter,
} from "@/lib/schemas";
import type { Notification } from "@/types/types";
import NotificationIcon from "./components/NotificationIcon";
import { useDeleteNotification } from "./hooks/useDeleteNotification";
import { useDeleteReadNotifications } from "./hooks/useDeleteReadNotifications";
import { useMarkNotificationRead } from "./hooks/useMarkNotificationRead";
import { useNotificationsPreview } from "./hooks/useNotificationsPreview";

const PAGE_SIZE = 20;

const READ_FILTER: Record<NotificationFilter, boolean | undefined> = {
  todas: undefined,
  "no-leidas": false,
  leidas: true,
};

const TABS: { filter: NotificationFilter; label: string }[] = [
  { filter: "todas", label: "Todas" },
  { filter: "no-leidas", label: "No leídas" },
  { filter: "leidas", label: "Leídas" },
];

// Bandeja completa (RF-NOT-04): filtro y página en la URL (?filtro=no-leidas&pagina=2). La ven
// los dos roles. No hay tiempo real: la lista se refresca cuando el sondeo de la campana trae
// notificaciones nuevas.
export default function NotificationsPage() {
  const [params] = useSearchParams();
  const { filter, page } = parseNotificationParams(params);
  const preview = useNotificationsPreview();

  const list = useQuery({
    queryKey: queryKeys.notifications(filter, page),
    queryFn: () =>
      listNotifications({
        read: READ_FILTER[filter],
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
    // Los fallos de la bandeja se avisan aquí, en la página (no con toasts).
    retry: false,
  });

  const unread = list.data?.unreadCount ?? preview.data?.unreadCount;
  // "Eliminar leídas" solo donde puede haber leídas, y si la página muestra alguna.
  const canDeleteRead =
    filter !== "no-leidas" && !!list.data?.items.some((n) => n.isRead);

  // Al marcar la última de una página de "No leídas", o al eliminar la última de una página,
  // se vuelve a la anterior.
  if (list.data && list.data.items.length === 0 && page > 1) {
    const back = new URLSearchParams(params);
    if (page - 1 <= 1) back.delete("pagina");
    else back.set("pagina", String(page - 1));
    const search = back.toString();
    return <Navigate to={search ? `?${search}` : "/notificaciones"} replace />;
  }

  return (
    <main className="px-gutter pt-6 pb-16 md:pt-8">
      <div className="mx-auto grid max-w-200 grid-cols-1 gap-6">
        <m.header {...ENTER} className="grid gap-5">
          <div>
            <h1 className="text-[26px] leading-tight font-bold tracking-tight md:text-[30px]">
              Notificaciones
            </h1>
            <p className="mt-1 text-[14.5px] text-muted-foreground">
              Lo que pasó con tus reservas y solicitudes. Se actualiza cada 30
              segundos.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabs current={filter} unread={unread} />
            {canDeleteRead && <DeleteReadButton />}
          </div>
        </m.header>

        {list.isPending ? (
          <ListSkeleton />
        ) : list.isError && !list.data ? (
          <SectionError error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <>
            {list.isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3 text-[14px]"
              >
                <span>
                  <span className="font-semibold">No pudimos actualizar.</span>{" "}
                  <span className="text-muted-foreground">
                    Ves la última versión que cargamos.
                  </span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => list.refetch()}
                >
                  <RotateCw /> Reintentar
                </Button>
              </div>
            )}
            {list.data.items.length === 0 ? (
              <EmptyInbox filter={filter} />
            ) : (
              <NotificationList
                items={list.data.items}
                now={list.dataUpdatedAt}
                dimmed={list.isPlaceholderData}
              />
            )}
            <Pagination page={page} totalPages={list.data.totalPages} />
          </>
        )}
      </div>
    </main>
  );
}

// RF-NOT-14: borra todas las leídas del usuario, no solo las de esta página. Las no leídas y
// la campana no cambian.
function DeleteReadButton() {
  const removeRead = useDeleteReadNotifications();
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" size="sm" className="rounded-full">
          <Trash2 /> Eliminar leídas
        </Button>
      }
      title="¿Eliminar las notificaciones leídas?"
      description="Se borrarán de forma permanente. No se puede deshacer."
      confirmLabel="Eliminar"
      destructive
      onConfirm={() => removeRead.mutateAsync()}
    />
  );
}

// Pestañas segmentadas como las del anfitrión: el fondo activo se desliza (layoutId).
function FilterTabs({
  current,
  unread,
}: {
  current: NotificationFilter;
  unread: number | undefined;
}) {
  const [params] = useSearchParams();
  const hrefFor = (filter: NotificationFilter) => {
    const next = new URLSearchParams(params);
    if (filter === "todas") next.delete("filtro");
    else next.set("filtro", filter);
    next.delete("pagina");
    const search = next.toString();
    return search ? `?${search}` : "/notificaciones";
  };

  return (
    <nav
      aria-label="Filtrar notificaciones"
      className="inline-flex w-fit rounded-full bg-secondary p-1"
    >
      {TABS.map(({ filter, label }) => {
        const active = filter === current;
        return (
          <Link
            key={filter}
            to={hrefFor(filter)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <m.span
                layoutId="notifications-filter"
                aria-hidden="true"
                transition={SEGMENT_SPRING}
                className="absolute inset-0 rounded-full bg-background shadow-float"
              />
            )}
            <span className="relative">{label}</span>
            {filter === "no-leidas" && unread !== undefined && unread > 0 && (
              <span className="relative min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 text-primary-foreground tabular-nums">
                <span className="sr-only">: </span>
                {unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function groupByDay(items: Notification[], now: number) {
  const groups: { key: string; label: string; items: Notification[] }[] = [];
  for (const n of items) {
    const key = dayKey(n.createdAt);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(n);
    else groups.push({ key, label: dayLabel(n.createdAt, now), items: [n] });
  }
  return groups;
}

function NotificationList({
  items,
  now,
  dimmed,
}: {
  items: Notification[];
  now: number;
  dimmed: boolean;
}) {
  return (
    <div
      className="grid gap-6 transition-opacity"
      style={{ opacity: dimmed ? 0.6 : 1 }}
    >
      {groupByDay(items, now).map((group) => (
        <section key={group.key} aria-labelledby={`day-${group.key}`}>
          <h2
            id={`day-${group.key}`}
            className="mb-2 text-[13px] font-bold tracking-wide text-muted-foreground uppercase"
          >
            {group.label}
          </h2>
          <ul className="divide-y divide-border-soft overflow-hidden rounded-2xl border border-border-soft">
            <AnimatePresence initial={false}>
              {group.items.map((n) => (
                <NotificationRow key={n.id} notification={n} />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ))}
    </div>
  );
}

// Fila: el título es el enlace principal y su área se extiende a toda la fila con ::after.
// Las acciones van como hermanas del enlace (nunca un botón dentro de un enlace).
function NotificationRow({ notification: n }: { notification: Notification }) {
  const reduce = useReducedMotion();
  const to = notificationDestination(n);
  const markRead = useMarkNotificationRead();
  const remove = useDeleteNotification();
  // Se marca antes de navegar, aunque el destino luego responda 403 o 404.
  const open = () => {
    if (!n.isRead) markRead.mutate(n);
  };

  return (
    <m.li
      layout={reduce ? false : "position"}
      // En "No leídas" la fila sale al marcarla; el resto se acomoda con layout.
      exit={reduce ? undefined : { opacity: 0, x: 24 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "relative flex gap-3 px-4 py-4 transition-colors sm:gap-4 sm:px-5",
        to && "hover:bg-secondary/60 has-[a:focus-visible]:bg-secondary/60",
        !n.isRead && "bg-primary-soft/40",
      )}
    >
      <NotificationIcon type={n.type} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[14.5px] leading-snug font-semibold">
            {to ? (
              <Link
                to={to}
                onClick={open}
                className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
              >
                {n.title}
              </Link>
            ) : (
              n.title
            )}
          </h3>
          <span className="flex shrink-0 items-center gap-2 text-[12.5px] text-muted-foreground">
            <time dateTime={n.createdAt}>{formatTime(n.createdAt)}</time>
            {!n.isRead && (
              <span
                className="size-2 rounded-full bg-primary"
                role="img"
                aria-label="Sin leer"
              />
            )}
          </span>
        </div>
        <p className="mt-1 text-[14px] whitespace-pre-line text-muted-foreground">
          {n.message}
        </p>
        {n.emailSent && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <Mail className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
            También por correo
          </p>
        )}
        {!n.isRead && (
          // Hermano del enlace y por encima de su ::after, para que el clic no navegue.
          <Button
            variant="outline"
            size="sm"
            className="relative z-10 mt-3 rounded-full"
            onClick={() => markRead.mutate(n)}
          >
            <Check /> Marcar como leída
          </Button>
        )}
      </div>
      {n.isRead && (
        // RF-NOT-14: solo las leídas. Por encima del ::after del enlace, para que el clic no
        // navegue ni marque nada.
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="Eliminar notificación"
                className="relative z-10 -my-1 -mr-2 shrink-0 self-center rounded-full text-muted-foreground hover:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  remove.mutate(n.id);
                }}
                disabled={remove.isPending && remove.variables === n.id}
              >
                <Trash2 className="size-4" />
              </Button>
            }
          />
          <TooltipContent>Eliminar</TooltipContent>
        </Tooltip>
      )}
    </m.li>
  );
}

function EmptyInbox({ filter }: { filter: NotificationFilter }) {
  const content = {
    todas: {
      title: "Aún no tienes notificaciones",
      text: "Aquí verás lo que pase con tus reservas y solicitudes.",
    },
    "no-leidas": {
      title: "Estás al día",
      text: "No tienes notificaciones sin leer.",
    },
    leidas: {
      title: "Nada leído todavía",
      text: "Las notificaciones que abras aparecerán aquí.",
    },
  }[filter];
  const Icon = filter === "no-leidas" ? CheckCheck : Inbox;

  return (
    <EmptyState
      illustration={
        <span className="grid size-16 place-items-center rounded-full bg-primary-soft text-primary">
          <Icon className="size-7" strokeWidth={1.6} />
        </span>
      }
      title={content.title}
      text={content.text}
    />
  );
}

function ListSkeleton() {
  return (
    <Loading label="Cargando notificaciones">
      <Skeleton className="mb-3 h-3 w-16 rounded-full" />
      <ul className="divide-y divide-border-soft rounded-2xl border border-border-soft">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex gap-4 px-5 py-4">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-3.5 w-1/2 rounded-full" />
              <Skeleton className="h-3 w-5/6 rounded-full" />
            </div>
          </li>
        ))}
      </ul>
    </Loading>
  );
}
