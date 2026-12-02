// Tipos del dominio tal como los devuelve la API de Wheelby.

export type Role = "Administrator" | "Standard";
export type UserStatus = "Active" | "PendingActivation" | "Disabled";

// Aviso informativo (no es un error) que el login muestra sobre el formulario.
export type AuthNotice = "expired" | "password-reset" | "activated";

// Estado de navegación entre las páginas de acceso: correo precargado y aviso.
export interface AuthRouteState {
  email?: string;
  notice?: AuthNotice;
}

// GET /auth/me
export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
}

// POST /auth/login
export interface LoginResult {
  accessToken: string;
  expiresAt: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

// GET /admin/users
export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  status: UserStatus;
  createdAt: string;
}

export type PermissionRequestStatus =
  "Pending" | "Approved" | "Applied" | "Rejected";

// GET /permissions/requests/mine y /admin/permissions/requests
export interface PermissionRequest {
  id: string;
  requesterId: string;
  permissionCode: string;
  // T4: nombre visible ("Verificación de cuenta", "Anfitrión"), adjuntos y términos aceptados.
  displayName: string;
  status: PermissionRequestStatus;
  approverId: string | null;
  createdAt: string;
  resolvedAt: string | null;
  rejectionReason: string | null;
  attachments: PermissionAttachment[];
  termsVersion: string | null;
  termsAcceptedAt: string | null;
}

// Un documento adjunto a una solicitud. missing: el usuario lo eliminó después de enviarla.
export interface PermissionAttachment {
  key: string;
  label: string;
  documentId: string;
  fileName: string | null;
  contentType: string | null;
  missing: boolean;
}

// GET /permissions/catalog: lo que exige cada permiso.
export interface PermissionDefinition {
  code: string;
  displayName: string;
  description: string;
  prerequisiteCodes: string[];
  requiredAttachments: {
    key: string;
    label: string;
    allowedContentTypes: string[];
  }[];
  termsVersion: string | null;
}

// GET /vehicles/available. Precios en DOP; los campos converted* llegan si se pide otra moneda.
export interface Vehicle {
  id: string;
  ownerId: string;
  brand: string;
  model: string;
  year: number;
  plate: string;
  pricePerDay: number;
  createdAt: string;
  currency: string;
  convertedPricePerDay: number | null;
  convertedCurrency: string | null;
  exchangeRate: number | null;
  type: VehicleType;
  city: string | null;
  description: string | null;
  isActive: boolean;
  // Primera foto (P4), o null: se muestra la ilustración de marca.
  coverPhotoId: string | null;
}

// GET /cities: un municipio del catálogo (RF-CAT-06). name es el nombre oficial que se guarda.
export interface Municipality {
  name: string;
  province: string;
}

export type VehicleType =
  "Car" | "Motorcycle" | "Bicycle" | "Scooter" | "Other";

// La API serializa el estado de la reserva como texto (JsonStringEnumConverter).
export const ReservationStatus = {
  Pending: "Pending",
  Confirmed: "Confirmed",
  InProgress: "InProgress",
  Completed: "Completed",
  Cancelled: "Cancelled",
} as const;
export type ReservationStatus =
  (typeof ReservationStatus)[keyof typeof ReservationStatus];

// GET /reservations/mine, /reservations/{id} y /admin/reservations.
// pricePerDay y totalAmount están congelados al reservar, en DOP.
export interface Reservation {
  id: string;
  vehicleId: string;
  renterId: string;
  ownerId: string;
  brand: string;
  model: string;
  year: number;
  plate: string;
  startDate: string;
  endDate: string;
  status: ReservationStatus;
  pricePerDay: number;
  days: number;
  totalAmount: number;
  cancellationReason: string | null;
  createdAt: string;
  currency: string;
  coverPhotoId: string | null;
}

// GET /vehicles/{id}/availability: rangos bloqueados (Confirmed e InProgress).
export interface VehicleAvailability {
  vehicleId: string;
  from: string;
  to: string;
  blocked: { startDate: string; endDate: string }[];
}

// GET /documents
export interface DocumentSummary {
  id: string;
  ownerId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
}

// GET /reservations/{id}/history. from es null en la creación; actorId es null si actuó el sistema.
export type ReservationActor = "Renter" | "Host" | "System";
export interface ReservationStatusChange {
  from: ReservationStatus | null;
  to: ReservationStatus;
  actor: ReservationActor;
  actorId: string | null;
  reason: string | null;
  at: string;
}

// GET /reservations/{id}/documents
export type ReservationDocumentKind = "Delivery" | "Return";
export interface ReservationDocument {
  documentId: string;
  kind: ReservationDocumentKind;
  attachedBy: string;
  attachedAt: string;
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
}

// GET /reservations/{id}/reviews y /vehicles/{id}/reviews
export interface Review {
  id: string;
  reservationId: string;
  vehicleId: string;
  authorId: string;
  authorRole: ReservationActor;
  subjectId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

// GET /vehicles/{id}/photos. La imagen: GET /vehicles/{id}/photos/{documentId}.
export interface VehiclePhoto {
  documentId: string;
  addedAt: string;
}

// ---------- Notificaciones (RF-NOT-04 a 07) ----------

// Tipos que emite el backend. Un tipo nuevo que el cliente no conozca se muestra con un ícono
// genérico y sin enlace (ver lib/notifications.ts), por eso el campo admite cualquier texto.
export type NotificationType =
  | "permission.request-created"
  | "permission.request-approved"
  | "permission.request-rejected"
  | "reservation.requested"
  | "reservation.confirmed"
  | "reservation.rejected"
  | "reservation.cancelled"
  | "reservation.expired"
  | "reservation.started"
  | "reservation.completed";

// GET /notifications (cada elemento)
export interface Notification {
  id: string;
  recipientId: string;
  type: NotificationType | (string & {});
  title: string;
  message: string;
  referenceId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  // Se encoló también un correo (la preferencia del usuario estaba encendida).
  emailSent: boolean;
}

// GET /notifications. unreadCount es el total de no leídas del usuario, sin importar el filtro.
// totalPages lo calcula el cliente (listNotifications) a partir de totalItems y pageSize.
export interface NotificationPage {
  items: Notification[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  unreadCount: number;
}

// GET /notifications/preferences
export interface NotificationPreferences {
  emailEnabled: boolean;
}

// ---------- Cola de correos (RF-NOT-11) ----------

export type EmailStatus = "Pending" | "Sent" | "Failed";

// GET /admin/notifications/emails. No trae el cuerpo, a propósito: los correos de cuenta llevan
// enlaces y códigos de un solo uso.
export interface QueuedEmail {
  id: string;
  to: string;
  subject: string;
  status: EmailStatus;
  attempts: number;
  createdAt: string;
  lastAttemptAt: string | null;
  sentAt: string | null;
  failedAt: string | null;
  lastError: string | null;
}

// ---------- Reportes (RF-REP-01 a 05) ----------

// "all": el Administrador ve todo · "own": el Estándar ve solo lo suyo. Lo decide la API.
export type ReportScope = "all" | "own";

// GET /reports/permission-requests. period es "yyyy-MM" (UTC); solo vienen grupos con datos.
export interface PermissionRequestsReportRow {
  period: string;
  status: PermissionRequestStatus | (string & {});
  count: number;
}

export interface PermissionRequestsReport {
  from: string;
  to: string;
  scope: ReportScope;
  total: number;
  rows: PermissionRequestsReportRow[];
}

// GET /reports/vehicle-revenue. Montos en DOP, los congelados al reservar.
export interface VehicleRevenueReportRow {
  vehicleId: string;
  brand: string;
  model: string;
  plate: string;
  reservations: number;
  days: number;
  totalAmount: number;
  averageAmount: number;
}

export interface VehicleRevenueReportTotals {
  reservations: number;
  days: number;
  totalAmount: number;
}

export interface VehicleRevenueReport {
  from: string;
  to: string;
  scope: ReportScope;
  currency: string;
  totals: VehicleRevenueReportTotals;
  rows: VehicleRevenueReportRow[];
}

// ---------- Auditoría (RF-AUD-01 y 07) ----------

export type AuditEntityType = "User" | "PermissionRequest" | "Document";

export type AuditAction =
  | "permission.request-approved"
  | "permission.request-rejected"
  | "document.uploaded"
  | "document.deleted"
  | "user.role-changed"
  | "user.disabled"
  | "user.enabled"
  | "user.password-reset"
  | "user.password-reset-forced"
  | "user.password-changed";

// GET /admin/audit (cada elemento). occurredAt en UTC. Los valores son objetos JSON (nunca
// texto) y nunca traen contraseñas, códigos ni tokens. Una acción nueva que el cliente no conozca
// se muestra con su texto crudo (ver lib/audit.ts).
export interface AuditEntry {
  id: string;
  occurredAt: string;
  actorId: string;
  actorEmail: string;
  // "Standard", "Administrator" o "System".
  actorRole: string;
  action: AuditAction | (string & {});
  entityType: AuditEntityType | (string & {});
  entityId: string;
  oldValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
}

export type AuditPage = PagedResult<AuditEntry>;

// Filtros de GET /admin/audit, todos opcionales. userId es QUIEN ACTUÓ; lo que le pasó a una
// entidad se pide con entityType + entityId. from y to: días UTC inclusivos (yyyy-MM-dd).
export interface AuditFilters {
  userId?: string;
  entityType?: AuditEntityType;
  entityId?: string;
  action?: string;
  from?: string;
  to?: string;
}
