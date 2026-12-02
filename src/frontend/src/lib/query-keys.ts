import type {
  AuditFilters,
  EmailStatus,
  ReservationStatus,
} from "@/types/types";

// Claves de TanStack Query, en un solo lugar para invalidar sin errores de tecleo.
export const queryKeys = {
  available: (q: object) => ["vehicles", "available", q] as const,
  // Catálogo de municipios: no cambia, se pide una vez.
  cities: ["cities"] as const,
  vehicle: (id: string) => ["vehicles", id] as const,
  availability: (id: string, from: string, to: string) =>
    ["vehicles", id, "availability", from, to] as const,
  vehicleReviews: (id: string) => ["vehicles", id, "reviews"] as const,
  vehiclePhotos: (id: string) => ["vehicles", id, "photos"] as const,
  // La imagen en sí no cambia nunca (un documento no se edita): se cachea aparte.
  photo: (documentId: string) => ["photo", documentId] as const,
  // Todo lo de una reserva cuelga de esta clave: invalidarla refresca detalle, historial, etc.
  reservation: (id: string) => ["reservation", id] as const,
  reservationPart: (id: string, part: string) =>
    ["reservation", id, part] as const,
  myReservations: (as: string, page?: number) =>
    page === undefined
      ? (["reservations", "mine", as] as const)
      : (["reservations", "mine", as, page] as const),
  myRequests: ["permissions", "mine"] as const,
  // T4: catálogo con requisitos y permisos concedidos. Todo cuelga de ["permissions"].
  permissionCatalog: ["permissions", "catalog"] as const,
  myPermissions: ["permissions", "granted"] as const,
  myVehicles: (page?: number) =>
    page === undefined
      ? (["vehicles", "mine"] as const)
      : (["vehicles", "mine", page] as const),
  // Todas las reservas recibidas (se leen completas para contar por pestaña y por vehículo).
  hostReservations: ["reservations", "mine", "host", "all"] as const,
  documents: (page?: number) =>
    page === undefined
      ? (["documents"] as const)
      : (["documents", page] as const),
  adminUsers: (page?: number) =>
    page === undefined
      ? (["admin", "users"] as const)
      : (["admin", "users", page] as const),
  adminRequests: ["admin", "requests"] as const,
  adminReservations: (status?: ReservationStatus, page?: number) =>
    ["admin", "reservations", status ?? "all", page ?? 1] as const,
  // Todo lo de notificaciones cuelga de ["notifications"]: se invalida de una vez.
  notificationsAll: ["notifications"] as const,
  // Campana: las 5 últimas no leídas y el contador.
  notificationsPreview: ["notifications", "preview"] as const,
  notifications: (filter: string, page: number) =>
    ["notifications", "list", filter, page] as const,
  notificationPreferences: ["notifications", "preferences"] as const,
  adminEmails: (status: EmailStatus | undefined, page: number) =>
    ["admin", "emails", status ?? "all", page] as const,
  adminEmail: (id: string) => ["admin", "emails", "detail", id] as const,
  // Totales por estado (pageSize=1 → totalItems), aparte de las páginas de la lista.
  adminEmailsCount: (status: EmailStatus) =>
    ["admin", "emails", "count", status] as const,
  // Reportes: from y to tal como se envían a la API (to exclusivo).
  permissionReport: (from: string, to: string) =>
    ["reports", "permission-requests", from, to] as const,
  revenueReport: (from: string, to: string) =>
    ["reports", "vehicle-revenue", from, to] as const,
  // Auditoría: lista por filtros y página, un registro y el contador de hoy (día UTC).
  adminAudit: (filters: AuditFilters, page: number) =>
    ["admin", "audit", filters, page] as const,
  adminAuditEntry: (id: string) => ["admin", "audit", "detail", id] as const,
  adminAuditToday: (day: string) => ["admin", "audit", "today", day] as const,
};
