import type {
  AuditEntry,
  AuditFilters,
  AuditPage,
  EmailStatus,
  PagedResult,
  PermissionRequest,
  QueuedEmail,
  Reservation,
  ReservationStatus,
  Role,
  UserSummary,
} from "@/types/types";
import { wheelbyApi } from "./wheelby-api";

// Endpoints del Administrador (/admin/*). La API exige el rol en todo el grupo.

export const listUsers = (page: number, pageSize: number) =>
  wheelbyApi
    .get<PagedResult<UserSummary>>("/admin/users", {
      params: { page, pageSize },
    })
    .then((r) => r.data);

export const changeRole = (id: string, role: Role) =>
  wheelbyApi.patch(`/admin/users/${id}/role`, { role });

export const disableUser = (id: string) =>
  wheelbyApi.post(`/admin/users/${id}/disable`);

export const enableUser = (id: string) =>
  wheelbyApi.post(`/admin/users/${id}/enable`);

export const forcePasswordReset = (id: string) =>
  wheelbyApi.post(`/admin/users/${id}/force-password-reset`);

export const listPendingRequests = (page: number, pageSize: number) =>
  wheelbyApi
    .get<PagedResult<PermissionRequest>>("/admin/permissions/requests", {
      params: { page, pageSize },
    })
    .then((r) => r.data);

export const approveRequest = (id: string) =>
  wheelbyApi.post(`/admin/permissions/requests/${id}/approve`);

export const rejectRequest = (id: string, reason: string) =>
  wheelbyApi.post(`/admin/permissions/requests/${id}/reject`, { reason });

export const listAllReservations = (
  status: ReservationStatus | undefined,
  page: number,
  pageSize: number,
) =>
  wheelbyApi
    .get<PagedResult<Reservation>>("/admin/reservations", {
      params: { status, page, pageSize },
    })
    .then((r) => r.data);

// RF-NOT-11: cola de correos, sin el cuerpo. status undefined = todos.
export const listQueuedEmails = (
  status: EmailStatus | undefined,
  page: number,
  pageSize: number,
) =>
  wheelbyApi
    .get<PagedResult<QueuedEmail>>("/admin/notifications/emails", {
      params: { status, page, pageSize },
    })
    .then((r) => r.data);

export const getQueuedEmail = (id: string) =>
  wheelbyApi
    .get<QueuedEmail>(`/admin/notifications/emails/${id}`)
    .then((r) => r.data);

// RF-AUD-07: historial de auditoría, solo lectura. Se mandan solo los filtros con valor.
// from y to van TAL CUAL: aquí los dos extremos son inclusivos (la API convierte "to" en
// to + 1 día). No se usa la conversión "hasta + 1 día" de reports.api.ts, que es para /reports,
// donde "to" es exclusivo.
export const listAuditEntries = (
  filters: AuditFilters,
  page: number,
  pageSize: number,
) =>
  wheelbyApi
    .get<AuditPage>("/admin/audit", {
      params: {
        ...Object.fromEntries(
          Object.entries(filters).filter(
            ([, value]) => value !== undefined && value !== "",
          ),
        ),
        page,
        pageSize,
      },
    })
    .then((r) => r.data);

// 404 (sin code propio) si el registro no existe.
export const getAuditEntry = (id: string) =>
  wheelbyApi.get<AuditEntry>(`/admin/audit/${id}`).then((r) => r.data);
