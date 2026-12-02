import { Bike, Car, Motorbike, Scooter, type LucideIcon } from "lucide-react";

import {
  ReservationStatus,
  type EmailStatus,
  type PermissionRequestStatus,
  type Role,
  type UserStatus,
  type VehicleType,
} from "@/types/types";

// Textos y variantes de badge de los estados que devuelve la API.

export type Variant =
  | "success"
  | "highlight"
  | "destructive"
  | "muted"
  | "soft"
  | "primary"
  | "outline";

export const ROLE_LABEL: Record<Role, string> = {
  Administrator: "Administrador",
  Standard: "Estándar",
};

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  Active: "Activa",
  PendingActivation: "Sin activar",
  Disabled: "Desactivada",
};

export const USER_STATUS_VARIANT: Record<UserStatus, Variant> = {
  Active: "success",
  PendingActivation: "highlight",
  Disabled: "muted",
};

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  [ReservationStatus.Pending]: "Solicitada",
  [ReservationStatus.Confirmed]: "Confirmada",
  [ReservationStatus.InProgress]: "En curso",
  [ReservationStatus.Completed]: "Completada",
  [ReservationStatus.Cancelled]: "Cancelada",
};

// Solicitada mostaza, Confirmada teal, En curso teal claro (con pulso), Completada verde y
// Cancelada gris.
export const RESERVATION_STATUS_VARIANT: Record<ReservationStatus, Variant> = {
  [ReservationStatus.Pending]: "highlight",
  [ReservationStatus.Confirmed]: "primary",
  [ReservationStatus.InProgress]: "soft",
  [ReservationStatus.Completed]: "success",
  [ReservationStatus.Cancelled]: "muted",
};

export const REQUEST_STATUS_LABEL: Record<PermissionRequestStatus, string> = {
  Pending: "Pendiente",
  Approved: "Aprobada",
  Applied: "Aprobada",
  Rejected: "Rechazada",
};

export const REQUEST_STATUS_VARIANT: Record<PermissionRequestStatus, Variant> =
  {
    Pending: "highlight",
    Approved: "success",
    Applied: "success",
    Rejected: "destructive",
  };

// Cola de correos (RF-NOT-11): Pendiente mostaza, Enviado verde y Fallido rojo.
export const EMAIL_STATUS_LABEL: Record<EmailStatus, string> = {
  Pending: "Pendiente",
  Sent: "Enviado",
  Failed: "Fallido",
};

export const EMAIL_STATUS_VARIANT: Record<EmailStatus, Variant> = {
  Pending: "highlight",
  Sent: "success",
  Failed: "destructive",
};

// Tipos de vehículo (P4), en el orden en que se ofrecen. Lucide no tiene ícono propio para
// "Otro": usa Car.
export const VEHICLE_TYPES: VehicleType[] = [
  "Car",
  "Motorcycle",
  "Bicycle",
  "Scooter",
  "Other",
];

export const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  Car: "Auto",
  Motorcycle: "Moto",
  Bicycle: "Bicicleta",
  Scooter: "Scooter",
  Other: "Otro",
};

export const VEHICLE_TYPE_ICON: Record<VehicleType, LucideIcon> = {
  Car: Car,
  Motorcycle: Motorbike,
  Bicycle: Bike,
  Scooter: Scooter,
  Other: Car,
};

// Sustantivo para el contador ("12 motos disponibles"), en singular y plural.
export const VEHICLE_TYPE_NOUN: Record<VehicleType, [string, string]> = {
  Car: ["auto", "autos"],
  Motorcycle: ["moto", "motos"],
  Bicycle: ["bicicleta", "bicicletas"],
  Scooter: ["scooter", "scooters"],
  Other: ["vehículo", "vehículos"],
};

export const vehicleNoun = (type: VehicleType | undefined, count: number) =>
  (type ? VEHICLE_TYPE_NOUN[type] : (["vehículo", "vehículos"] as const))[
    count === 1 ? 0 : 1
  ];
