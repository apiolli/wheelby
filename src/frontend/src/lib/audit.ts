import {
  BadgeCheck,
  FileUp,
  FileX,
  History,
  KeyRound,
  ShieldX,
  UserCheck,
  UserCog,
  UserX,
  type LucideIcon,
} from "lucide-react";

import { formatBytes, formatDateTime } from "./format";
import {
  REQUEST_STATUS_LABEL,
  ROLE_LABEL,
  USER_STATUS_LABEL,
  type Variant,
} from "./labels";
import { permissionLabel } from "./permissions";
import type { AuditAction, AuditEntityType, AuditEntry } from "@/types/types";

// Única fuente de cómo se muestra la auditoría (RF-AUD-07): etiquetas, íconos, tonos y la
// traducción de los valores. Todo se devuelve como TEXTO: nada se renderiza como HTML.

export type AuditTone =
  "primary" | "highlight" | "success" | "destructive" | "muted";

// Círculo del ícono: fondo suave y trazo del mismo tono (igual que las notificaciones).
export const AUDIT_TONE_CLASS: Record<AuditTone, string> = {
  primary: "bg-primary-soft text-primary",
  highlight: "bg-highlight-soft text-highlight-strong",
  success: "bg-success-soft text-success",
  destructive: "bg-destructive-soft text-destructive",
  muted: "bg-secondary text-muted-foreground",
};

export interface ActionMeta {
  label: string;
  icon: LucideIcon;
  tone: AuditTone;
  entityType: AuditEntityType | null;
}

export const ACTION_META: Record<AuditAction, ActionMeta> = {
  "permission.request-approved": {
    label: "Aprobó una solicitud",
    icon: BadgeCheck,
    tone: "success",
    entityType: "PermissionRequest",
  },
  "permission.request-rejected": {
    label: "Rechazó una solicitud",
    icon: ShieldX,
    tone: "destructive",
    entityType: "PermissionRequest",
  },
  "document.uploaded": {
    label: "Subió un documento",
    icon: FileUp,
    tone: "primary",
    entityType: "Document",
  },
  "document.deleted": {
    label: "Eliminó un documento",
    icon: FileX,
    tone: "destructive",
    entityType: "Document",
  },
  "user.role-changed": {
    label: "Cambió el rol",
    icon: UserCog,
    tone: "highlight",
    entityType: "User",
  },
  "user.disabled": {
    label: "Desactivó una cuenta",
    icon: UserX,
    tone: "destructive",
    entityType: "User",
  },
  "user.enabled": {
    label: "Reactivó una cuenta",
    icon: UserCheck,
    tone: "success",
    entityType: "User",
  },
  "user.password-reset": {
    label: "Restableció su contraseña",
    icon: KeyRound,
    tone: "primary",
    entityType: "User",
  },
  "user.password-reset-forced": {
    label: "Forzó un restablecimiento",
    icon: KeyRound,
    tone: "highlight",
    entityType: "User",
  },
  "user.password-changed": {
    label: "Cambió su contraseña",
    icon: KeyRound,
    tone: "primary",
    entityType: "User",
  },
};

export const AUDIT_ACTIONS = Object.keys(ACTION_META) as AuditAction[];

// Una acción que el cliente aún no conoce: su texto crudo y un ícono genérico. Nunca rompe.
export function actionMeta(action: string): ActionMeta {
  return Object.hasOwn(ACTION_META, action)
    ? ACTION_META[action as AuditAction]
    : { label: action, icon: History, tone: "muted", entityType: null };
}

export const ENTITY_LABEL: Record<AuditEntityType, string> = {
  User: "Usuario",
  PermissionRequest: "Solicitud de permiso",
  Document: "Documento",
};

// Versión corta, para chips y textos compactos.
export const ENTITY_SHORT_LABEL: Record<AuditEntityType, string> = {
  User: "Usuario",
  PermissionRequest: "Solicitud",
  Document: "Documento",
};

export const entityLabel = (type: string) =>
  Object.hasOwn(ENTITY_LABEL, type)
    ? ENTITY_LABEL[type as AuditEntityType]
    : type;

export const FIELD_LABEL: Record<string, string> = {
  status: "Estado",
  role: "Rol",
  state: "Existencia",
  credential: "Contraseña",
  initiatedBy: "Iniciado por",
  completedBy: "Completado por",
  sessionsRevoked: "Sesiones cerradas",
  resetCodePending: "Código pendiente",
  disabledAt: "Desactivada el",
  permissionCode: "Permiso",
  requesterId: "Solicitante",
  resolvedBy: "Resuelta por",
  resolvedAt: "Resuelta el",
  rejectionReason: "Motivo del rechazo",
  ownerId: "Dueño",
  fileName: "Archivo",
  contentType: "Tipo de archivo",
  sizeBytes: "Tamaño",
  uploadedAt: "Subido el",
  deletedAt: "Eliminado el",
  deletedBy: "Eliminado por",
};

// Una clave desconocida se muestra con su nombre crudo.
export const fieldLabel = (key: string) => FIELD_LABEL[key] ?? key;

export const SYSTEM_ACTOR_ID = "00000000-0000-0000-0000-000000000000";

export const isSystemActor = (entry: Pick<AuditEntry, "actorId">) =>
  entry.actorId === SYSTEM_ACTOR_ID;

export const ACTOR_ROLE_LABEL: Record<string, string> = {
  ...ROLE_LABEL,
  System: "Sistema",
};

export const actorRoleVariant = (role: string): Variant =>
  role === "Administrator"
    ? "primary"
    : role === "System"
      ? "muted"
      : "outline";

// Los mismos textos que el resto de la interfaz (lib/labels.ts), sin duplicarlos.
const STATUS_LABEL: Record<string, string> = {
  ...USER_STATUS_LABEL,
  ...REQUEST_STATUS_LABEL,
};

const VALUE_LABEL: Record<string, Record<string, string>> = {
  status: STATUS_LABEL,
  role: ROLE_LABEL,
  credential: {
    set: "Definida",
    reset: "Restablecida",
    changed: "Cambiada",
    "blocked-until-reset": "Bloqueada hasta restablecer",
  },
  initiatedBy: { self: "El propio usuario", administrator: "El Administrador" },
  completedBy: { self: "El propio usuario", administrator: "El Administrador" },
  state: { absent: "No existía", active: "Activo", deleted: "Eliminado" },
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// "2026-11-30 02:46 UTC"
export const formatUtc = (iso: string) => {
  const d = new Date(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
};

export type UserLookup = (id: string) => { fullName: string } | undefined;

// Un valor listo para mostrar: el texto y, si aplica, el detalle para un Tooltip.
export interface AuditValue {
  text: string;
  tooltip?: string;
}

// Traduce un valor de oldValues/newValues a texto plano.
export function formatAuditValue(
  key: string,
  value: unknown,
  userLookup: UserLookup,
): AuditValue {
  if (value === null || value === undefined) return { text: "—" };
  if (typeof value === "boolean") return { text: value ? "Sí" : "No" };
  if (key === "sizeBytes" && typeof value === "number")
    return { text: formatBytes(value), tooltip: `${value} bytes` };
  if (typeof value === "string") {
    const known = VALUE_LABEL[key]?.[value];
    if (known) return { text: known };
    if (key === "permissionCode")
      return { text: permissionLabel(value), tooltip: value };
    if (ISO_DATE_TIME.test(value) && !Number.isNaN(Date.parse(value)))
      return { text: formatDateTime(value), tooltip: formatUtc(value) };
    if (GUID.test(value)) {
      const user = userLookup(value);
      if (user) return { text: user.fullName, tooltip: value };
    }
    return { text: value };
  }
  if (typeof value === "number") return { text: String(value) };
  return { text: JSON.stringify(value) };
}

// "Ser anfitrión (publicar vehículos)" → "Ser anfitrión": cabe en una línea de tabla.
const shortPermission = (code: unknown) =>
  typeof code === "string"
    ? permissionLabel(code).replace(/\s*\(.*\)$/, "")
    : "";

const valueOf = (key: string, value: unknown) =>
  formatAuditValue(key, value, () => undefined).text;

const change = (key: string, entry: AuditEntry) =>
  `${valueOf(key, entry.oldValues[key])} → ${valueOf(key, entry.newValues[key])}`;

// Una línea de resumen para la tabla. Lo detallado está en el panel.
export function summarize(entry: AuditEntry): string {
  const now = entry.newValues;
  const before = entry.oldValues;
  switch (entry.action) {
    case "user.role-changed":
      return change("role", entry);
    case "user.disabled":
    case "user.enabled":
      return change("status", entry);
    case "document.uploaded":
    case "document.deleted": {
      const fileName = now.fileName ?? before.fileName;
      const size = now.sizeBytes ?? before.sizeBytes;
      return [
        typeof fileName === "string" ? fileName : null,
        typeof size === "number" ? formatBytes(size) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "permission.request-approved":
      return shortPermission(now.permissionCode ?? before.permissionCode);
    case "permission.request-rejected": {
      const permission = shortPermission(
        now.permissionCode ?? before.permissionCode,
      );
      return typeof now.rejectionReason === "string"
        ? `${permission} · motivo: ${now.rejectionReason}`
        : permission;
    }
    case "user.password-reset":
      return "Con código, por el propio usuario";
    case "user.password-reset-forced":
      return "Iniciado por el Administrador";
    case "user.password-changed":
      return "Por el propio usuario";
    default:
      return "";
  }
}

// Nombre de un documento a partir de sus registros: el fileName está en newValues u oldValues
// de toda acción document.* (la lista de documentos no trae los borrados).
export function documentName(
  entries: AuditEntry[] | undefined,
  documentId: string,
) {
  for (const entry of entries ?? []) {
    if (entry.entityType !== "Document" || entry.entityId !== documentId)
      continue;
    const name = entry.newValues.fileName ?? entry.oldValues.fileName;
    if (typeof name === "string") return name;
  }
  return undefined;
}

// "3f2a…": referencia corta de un id que no se puede resolver a un nombre.
export const shortRef = (id: string) => `${id.slice(0, 4)}…`;

// Nombre legible de la entidad, si se puede resolver sin otra petición: el usuario por su id,
// el documento por el fileName del propio registro y la solicitud por su permiso.
export function entityName(
  entry: AuditEntry,
  userLookup: UserLookup,
): string | undefined {
  switch (entry.entityType) {
    case "User":
      return userLookup(entry.entityId)?.fullName;
    case "Document":
      return documentName([entry], entry.entityId);
    case "PermissionRequest":
      return (
        shortPermission(
          entry.newValues.permissionCode ?? entry.oldValues.permissionCode,
        ) || undefined
      );
    default:
      return undefined;
  }
}

const TIME_SHORT = new Intl.DateTimeFormat("es-DO", { timeStyle: "short" });
const DAY_MONTH = new Intl.DateTimeFormat("es-DO", {
  day: "numeric",
  month: "short",
});
const localDayKey = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// "hoy 2:32 p. m." o "29 nov 10:47 p. m." (con el año si no es el actual), en hora local.
export function formatWhen(iso: string, now: number) {
  const d = new Date(iso);
  const today = new Date(now);
  const time = TIME_SHORT.format(d);
  if (localDayKey(d) === localDayKey(today)) return `hoy ${time}`;
  const day = DAY_MONTH.format(d).replace(".", "");
  const year =
    d.getFullYear() !== today.getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${day}${year} ${time}`;
}

// "hace 1 min", "hace 2 h"…, para "Actualizado hace…".
const RELATIVE = new Intl.RelativeTimeFormat("es-DO", { style: "short" });
export function formatAgo(timestamp: number, now: number) {
  const minutes = Math.max(0, Math.round((now - timestamp) / 60_000));
  if (minutes < 1) return "hace un momento";
  if (minutes < 60) return RELATIVE.format(-minutes, "minute");
  return RELATIVE.format(-Math.round(minutes / 60), "hour");
}

// Parámetros de /admin/auditoria que son filtros (los que quita "Limpiar filtros").
export const AUDIT_FILTER_PARAMS = [
  "usuario",
  "tipo",
  "entidad",
  "accion",
  "desde",
  "hasta",
];

// Hoy en UTC (yyyy-MM-dd): el día del filtro de auditoría, no el de la hora local.
export const todayUtcDay = () => new Date().toISOString().slice(0, 10);
