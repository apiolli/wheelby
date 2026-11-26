import { useEffect, useState, type ComponentProps } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Bell, CheckCheck } from "lucide-react";
import { Link } from "react-router";
import { cn } from "cn";

import EmptyState from "@/components/custom/EmptyState";
import { Skeleton } from "@/components/custom/Skeletons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { formatRelative, notificationDestination } from "@/lib/notifications";
import { useBellStore } from "@/stores/notifications.store";
import type { Notification } from "@/types/types";
import { useMarkNotificationRead } from "../hooks/useMarkNotificationRead";
import { useNotificationsPreview } from "../hooks/useNotificationsPreview";
import NotificationIcon from "./NotificationIcon";

// Campana con el número de no leídas. Abre las 5 últimas en un Popover (escritorio) o en un
// Sheet desde abajo (móvil), con "Ver todas" hacia /notificaciones.
export default function NotificationBell({
  align = "end",
  className,
}: {
  align?: "start" | "end";
  className?: string;
}) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [open, setOpen] = useState(false);
  const setBellOpen = useBellStore((s) => s.setOpen);
  const preview = useNotificationsPreview();
  const count = preview.data?.unreadCount ?? 0;

  // Con la campana abierta no se avisa con toast de las nuevas: ya se ven aquí.
  useEffect(() => {
    if (!open) return;
    setBellOpen(true);
    return () => setBellOpen(false);
  }, [open, setBellOpen]);

  const panel = <BellPanel preview={preview} onClose={() => setOpen(false)} />;

  if (isDesktop)
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<BellButton count={count} className={className} />}
        />
        <PopoverContent
          align={align}
          className="flex max-h-[min(34rem,var(--available-height))] w-96 flex-col overflow-hidden p-0"
        >
          {panel}
        </PopoverContent>
      </Popover>
    );

  return (
    <>
      <BellButton
        count={count}
        className={className}
        onClick={() => setOpen(true)}
        aria-expanded={open}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] pb-[env(safe-area-inset-bottom)]"
        >
          {panel}
        </SheetContent>
      </Sheet>
    </>
  );
}

function BellButton({
  count,
  className,
  ...props
}: ComponentProps<"button"> & { count: number }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      aria-label={`Notificaciones, ${count} sin leer`}
      {...props}
      className={cn(
        "relative grid size-11 shrink-0 place-items-center rounded-full transition-colors outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-secondary",
        className,
      )}
    >
      <Bell className="size-5" strokeWidth={1.8} />
      <AnimatePresence initial={false}>
        {count > 0 && (
          <m.span
            key="badge"
            aria-hidden="true"
            initial={reduce ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={reduce ? undefined : { scale: 0.4, opacity: 0 }}
            transition={{ type: "spring", bounce: 0.35, duration: 0.35 }}
            className="absolute top-1 right-0.5 h-4.5 min-w-4.5 rounded-full bg-destructive px-1 text-center text-[10.5px] leading-4.5 font-bold text-primary-foreground tabular-nums ring-2 ring-background"
          >
            {count > 9 ? "9+" : count}
          </m.span>
        )}
      </AnimatePresence>
    </button>
  );
}

function BellPanel({
  preview,
  onClose,
}: {
  preview: ReturnType<typeof useNotificationsPreview>;
  onClose: () => void;
}) {
  const { data } = preview;
  const markRead = useMarkNotificationRead();
  // Se marca (optimista) y se cierra; el enlace, si lo hay, navega después.
  const pick = (n: Notification) => {
    markRead.mutate(n);
    onClose();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-baseline justify-between gap-3 border-b border-border-soft px-5 py-4 max-md:pr-14">
        <SheetOrPopoverTitle>Notificaciones</SheetOrPopoverTitle>
        {data && data.unreadCount > 0 && (
          <span className="text-[12.5px] text-muted-foreground tabular-nums">
            {data.unreadCount} sin leer
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!data ? (
          preview.isError ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted-foreground">
              No pudimos cargar tus notificaciones.
            </p>
          ) : (
            <ul aria-busy="true" aria-label="Cargando notificaciones">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex gap-3 px-5 py-3.5">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="grid flex-1 gap-2">
                    <Skeleton className="h-3.5 w-2/3 rounded-full" />
                    <Skeleton className="h-3 w-full rounded-full" />
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : data.items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              illustration={
                <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
                  <CheckCheck className="size-6" strokeWidth={1.8} />
                </span>
              }
              title="Estás al día"
              text="No tienes notificaciones sin leer."
            />
          </div>
        ) : (
          <ul className="divide-y divide-border-soft">
            <AnimatePresence initial={false}>
              {data.items.map((n) => (
                <PreviewItem
                  key={n.id}
                  notification={n}
                  now={preview.dataUpdatedAt}
                  onPick={() => pick(n)}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="border-t border-border-soft p-2">
        <Link
          to="/notificaciones"
          onClick={onClose}
          className="flex h-10 items-center justify-center rounded-xl text-[14px] font-semibold text-primary transition-colors outline-none hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring"
        >
          Ver todas
        </Link>
      </div>
    </div>
  );
}

// En el Sheet el título es el del diálogo (lo anuncia el lector de pantalla); en el Popover,
// un encabezado normal.
function SheetOrPopoverTitle({ children }: { children: string }) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  return isDesktop ? (
    <h2 className="text-[15px] font-bold">{children}</h2>
  ) : (
    <SheetTitle className="text-[15px]">{children}</SheetTitle>
  );
}

function PreviewItem({
  notification: n,
  now,
  onPick,
}: {
  notification: Notification;
  now: number;
  onPick: () => void;
}) {
  const reduce = useReducedMotion();
  const to = notificationDestination(n);
  const body = (
    <>
      <NotificationIcon type={n.type} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-snug font-semibold">
          {n.title}
        </span>
        <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted-foreground">
          {n.message}
        </span>
        <time
          dateTime={n.createdAt}
          className="mt-1 block text-[12px] text-muted-foreground"
        >
          {formatRelative(n.createdAt, now)}
        </time>
      </span>
    </>
  );
  const rowClass =
    "flex w-full gap-3 px-5 py-3.5 text-left transition-colors outline-none hover:bg-secondary focus-visible:bg-secondary";

  return (
    <m.li
      layout={reduce ? false : "position"}
      exit={reduce ? undefined : { opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}
      className="overflow-hidden"
    >
      {to ? (
        <Link to={to} onClick={onPick} className={rowClass}>
          {body}
        </Link>
      ) : (
        // Sin destino: solo se marca como leída.
        <button type="button" onClick={onPick} className={rowClass}>
          {body}
        </button>
      )}
    </m.li>
  );
}
