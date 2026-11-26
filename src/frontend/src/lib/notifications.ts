import {
  BadgeCheck,
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  CalendarX2,
  CarFront,
  CircleCheck,
  CircleX,
  KeyRound,
  type LucideIcon,
} from "lucide-react";

import type { Notification, NotificationType } from "@/types/types";

// Cómo se ve cada tipo de notificación y a dónde lleva. El texto (título y mensaje) lo arma el
// backend; aquí solo se decide el ícono, el tono y el destino.

export type NotificationTone =
  "primary" | "highlight" | "success" | "destructive" | "muted";

// Fondo suave y trazo del mismo tono, igual que las tarjetas del panel.
export const NOTIFICATION_TONE_CLASS: Record<NotificationTone, string> = {
  primary: "bg-primary-soft text-primary",
  highlight: "bg-highlight-soft text-highlight-strong",
  success: "bg-success-soft text-success",
  destructive: "bg-destructive-soft text-destructive",
  muted: "bg-secondary text-muted-foreground",
};

interface NotificationKind {
  icon: LucideIcon;
  tone: NotificationTone;
  // null: la notificación no lleva a ningún lado.
  destination: (referenceId: string | null) => string | null;
}

// Las reservas las ven las dos partes y el Administrador en /reservas/{id}.
const toReservation = (referenceId: string | null) =>
  referenceId ? `/reservas/${referenceId}` : null;

const KINDS: Record<NotificationType, NotificationKind> = {
  // Al Administrador: hay una solicitud nueva que revisar.
  "permission.request-created": {
    icon: KeyRound,
    tone: "highlight",
    destination: () => "/admin/verificaciones",
  },
  "permission.request-approved": {
    icon: BadgeCheck,
    tone: "success",
    destination: () => "/perfil/anfitrion",
  },
  "permission.request-rejected": {
    icon: CircleX,
    tone: "destructive",
    destination: () => "/perfil/anfitrion",
  },
  "reservation.requested": {
    icon: CalendarPlus,
    tone: "highlight",
    destination: toReservation,
  },
  "reservation.confirmed": {
    icon: CalendarCheck,
    tone: "primary",
    destination: toReservation,
  },
  "reservation.rejected": {
    icon: CalendarX,
    tone: "destructive",
    destination: toReservation,
  },
  "reservation.cancelled": {
    icon: CalendarX2,
    tone: "muted",
    destination: toReservation,
  },
  "reservation.expired": {
    icon: CalendarClock,
    tone: "muted",
    destination: toReservation,
  },
  "reservation.started": {
    icon: CarFront,
    tone: "primary",
    destination: toReservation,
  },
  "reservation.completed": {
    icon: CircleCheck,
    tone: "success",
    destination: toReservation,
  },
};

// Un tipo que el cliente aún no conoce: ícono genérico y sin enlace. Nunca rompe.
const UNKNOWN: NotificationKind = {
  icon: Bell,
  tone: "muted",
  destination: () => null,
};

export function notificationKind(type: string) {
  return Object.hasOwn(KINDS, type) ? KINDS[type as NotificationType] : UNKNOWN;
}

export const notificationDestination = (n: Notification) =>
  notificationKind(n.type).destination(n.referenceId);

export const isReservationType = (type: string) =>
  type.startsWith("reservation.") && Object.hasOwn(KINDS, type);

// "hace 5 min", "hace 2 h", "hace 3 días"; pasada una semana, la fecha corta.
const RELATIVE = new Intl.RelativeTimeFormat("es-DO", {
  numeric: "auto",
  style: "short",
});
const SHORT_DATE = new Intl.DateTimeFormat("es-DO", {
  day: "numeric",
  month: "short",
});

export function formatRelative(iso: string, now: number) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return "ahora";
  if (abs < 3600) return RELATIVE.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return RELATIVE.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400)
    return RELATIVE.format(Math.round(seconds / 86_400), "day");
  return SHORT_DATE.format(new Date(iso));
}

// Agrupación de la bandeja por día, en la hora local de quien la mira.
const DAY_KEY = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const LONG_DAY = new Intl.DateTimeFormat("es-DO", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const LONG_DAY_YEAR = new Intl.DateTimeFormat("es-DO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("es-DO", { timeStyle: "short" });

export const dayKey = (iso: string) => DAY_KEY(new Date(iso));

// "Hoy", "Ayer" o "martes, 24 de noviembre" (con año si no es el actual).
export function dayLabel(iso: string, now: number) {
  const d = new Date(iso);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (DAY_KEY(d) === DAY_KEY(today)) return "Hoy";
  if (DAY_KEY(d) === DAY_KEY(yesterday)) return "Ayer";
  const text = (
    d.getFullYear() === today.getFullYear() ? LONG_DAY : LONG_DAY_YEAR
  ).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// "2:05 p. m."
export const formatTime = (iso: string) => TIME.format(new Date(iso));
