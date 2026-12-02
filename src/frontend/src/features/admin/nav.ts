import {
  BadgeCheck,
  BarChart3,
  Bell,
  CalendarDays,
  FileText,
  LayoutDashboard,
  Mail,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";

// Secciones del panel. Las futuras se añaden aquí con su ruta.
export const ADMIN_NAV: {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  // Muestra el número de notificaciones sin leer junto a la etiqueta.
  unreadCounter?: boolean;
}[] = [
  { to: "/admin", label: "Resumen", icon: LayoutDashboard, end: true },
  { to: "/admin/usuarios", label: "Usuarios", icon: Users },
  { to: "/admin/verificaciones", label: "Verificaciones", icon: BadgeCheck },
  { to: "/admin/reservas", label: "Reservas", icon: CalendarDays },
  { to: "/admin/documentos", label: "Documentos", icon: FileText },
  { to: "/admin/correos", label: "Correos", icon: Mail },
  { to: "/admin/reportes", label: "Reportes", icon: BarChart3 },
  { to: "/admin/auditoria", label: "Auditoría", icon: ScrollText },
  // La bandeja es la misma de los dos roles: vive fuera del panel, en /notificaciones.
  {
    to: "/notificaciones",
    label: "Notificaciones",
    icon: Bell,
    unreadCounter: true,
  },
];
