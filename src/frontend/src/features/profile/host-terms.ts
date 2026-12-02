// RF-ANF-01: términos de anfitrión. La versión debe coincidir con TermsVersion de
// PublishVehiclePermissionDefinition (backend): al cambiar el texto, sube las dos.
export const HOST_TERMS_VERSION = "anfitrion-2026-12";

export const HOST_TERMS = [
  "Publicas solo vehículos que son tuyos o que estás autorizado a alquilar, con la matrícula a tu nombre.",
  "El vehículo tiene el seguro y la revista vigentes durante cada alquiler.",
  "Las fotos y los datos del anuncio corresponden al vehículo real.",
  "Respondes cada solicitud de reserva antes de que venza y cumples las reservas que confirmas.",
  "Entregas el vehículo limpio, con el combustible acordado y en el estado del anuncio.",
  "Wheelby puede retirar tu permiso de anfitrión si incumples estas reglas.",
] as const;
