import {
  BadgeCheck,
  Bell,
  CalendarDays,
  FileText,
  IdCard,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export interface ProfileSection {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  // Las secciones de alquiler son solo del rol Estándar: la API no deja al Administrador
  // reservar ni publicar.
  standardOnly?: boolean;
}

export const PROFILE_SECTIONS: ProfileSection[] = [
  {
    id: "cuenta",
    label: "Cuenta",
    description: "Tus datos y tu rol",
    icon: UserRound,
  },
  {
    id: "seguridad",
    label: "Seguridad",
    description: "Contraseña y sesión",
    icon: ShieldCheck,
  },
  {
    id: "verificacion",
    label: "Verificación",
    description: "Cédula y licencia",
    icon: IdCard,
    standardOnly: true,
  },
  {
    id: "reservas",
    label: "Mis reservas",
    description: "Tus viajes y su estado",
    icon: CalendarDays,
    standardOnly: true,
  },
  {
    id: "anfitrion",
    label: "Anfitrión",
    description: "Comparte tu vehículo",
    icon: BadgeCheck,
    standardOnly: true,
  },
  {
    id: "notificaciones",
    label: "Correo y avisos",
    description: "Notificaciones por correo",
    icon: Bell,
  },
  {
    id: "documentos",
    label: "Documentos",
    description: "Tus archivos",
    icon: FileText,
  },
];
