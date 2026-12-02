import { z } from "zod";

import type { VehicleType } from "@/types/types";
import { PASSWORD_RULES } from "./password";

// Validaciones de formularios y de parámetros de URL, en un solo lugar. Los mensajes son los que
// ve la persona usuaria; las reglas coinciden con las del backend.

export const emailSchema = z
  .string()
  .trim()
  .pipe(z.email("Escribe un correo válido."));

export const passwordSchema = PASSWORD_RULES.reduce(
  (schema, rule) => schema.refine(rule.test, rule.label),
  z.string(),
);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Escribe tu contraseña."),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Escribe tu nombre y apellido.")
    .max(100, "El nombre es demasiado largo."),
  email: emailSchema,
  password: passwordSchema,
  accepted: z.literal(true, "Acepta los términos para continuar."),
});

export const RESET_CODE_LENGTH = 6;

export const resetSchema = z
  .object({
    code: z
      .string()
      .regex(
        new RegExp(`^\\d{${RESET_CODE_LENGTH}}$`),
        `El código tiene ${RESET_CODE_LENGTH} dígitos.`,
      ),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.confirm.length > 0 && v.confirm === v.password, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden.",
  });

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Escribe tu contraseña actual."),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password !== v.current, {
    path: ["password"],
    message: "Debe ser distinta de la actual.",
  })
  .refine((v) => v.confirm.length > 0 && v.confirm === v.password, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden.",
  });

// Mínimo del motivo que acompaña un rechazo o una cancelación del anfitrión.
export const MIN_REASON = 10;
export const MAX_REASON = 500;
export const reasonSchema = z
  .string()
  .trim()
  .min(MIN_REASON, `Escribe al menos ${MIN_REASON} caracteres.`)
  .max(MAX_REASON, `El motivo no puede pasar de ${MAX_REASON} caracteres.`);

const CURRENT_YEAR = new Date().getFullYear();

// Mismas reglas que Vehicle.Create en el backend.
export const vehicleSchema = z.object({
  brand: z
    .string()
    .trim()
    .min(1, "Escribe la marca.")
    .max(60, "Máximo 60 caracteres."),
  model: z
    .string()
    .trim()
    .min(1, "Escribe el modelo.")
    .max(60, "Máximo 60 caracteres."),
  year: z.coerce
    .number<string>("Escribe el año.")
    .int("Escribe el año.")
    .min(1980, `El año debe estar entre 1980 y ${CURRENT_YEAR + 1}.`)
    .max(
      CURRENT_YEAR + 1,
      `El año debe estar entre 1980 y ${CURRENT_YEAR + 1}.`,
    ),
  plate: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,10}$/, "De 3 a 10 letras, números o guiones."),
  pricePerDay: z.coerce
    .number<string>("Escribe el precio por día.")
    .positive("El precio debe ser mayor que cero.")
    .max(1_000_000, "El precio no puede pasar de 1,000,000."),
});

// ---------- Fechas (YYYY-MM-DD, en hora local) ----------

export const isoDay = (d: Date) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};

export const today = () => isoDay(new Date());

// Un día de calendario se envía como el inicio de ese día en hora local.
export const dayStartIso = (day: string) =>
  new Date(`${day}T00:00:00`).toISOString();

export const daysBetween = (from: string, to: string) =>
  Math.round(
    (new Date(`${to}T12:00:00`).getTime() -
      new Date(`${from}T12:00:00`).getTime()) /
      86_400_000,
  );

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Rango de un alquiler: empieza a partir de mañana (el backend exige un inicio futuro) y dura al
// menos un día.
export const rangeSchema = z
  .object({ from: daySchema, to: daySchema })
  .refine((r) => r.from > today(), {
    path: ["from"],
    message: "La fecha de inicio debe ser a partir de mañana.",
  })
  .refine((r) => r.to > r.from, {
    path: ["to"],
    message: "La devolución debe ser después de la recogida.",
  });

export const CURRENCIES = ["DOP", "USD", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

// Búsqueda del catálogo en la URL: ?desde=2026-12-01&hasta=2026-12-04&moneda=USD&pagina=2.
// Si algo falta o no vale, se usa un valor por defecto en vez de mostrar un error.
export function parseCatalogParams(params: URLSearchParams) {
  const defaults = { from: addDays(today(), 1), to: addDays(today(), 4) };
  const range = rangeSchema.safeParse({
    from: params.get("desde"),
    to: params.get("hasta"),
  });
  const currency = z.enum(CURRENCIES).catch("DOP").parse(params.get("moneda"));
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .catch(1)
    .parse(params.get("pagina"));
  return {
    ...(range.success ? range.data : defaults),
    currency,
    page,
    custom: range.success,
    ...parseVehicleFilters(params),
  };
}

// Tipo de vehículo en la URL con slugs en español (?tipo=moto) ↔ valor de la API.
export const VEHICLE_TYPE_SLUGS = {
  auto: "Car",
  moto: "Motorcycle",
  bicicleta: "Bicycle",
  scooter: "Scooter",
  otro: "Other",
} as const satisfies Record<string, VehicleType>;
export type VehicleTypeSlug = keyof typeof VEHICLE_TYPE_SLUGS;

export const vehicleTypeSlug = (type: VehicleType) =>
  (Object.keys(VEHICLE_TYPE_SLUGS) as VehicleTypeSlug[]).find(
    (slug) => VEHICLE_TYPE_SLUGS[slug] === type,
  )!;

// Mismo límite que Vehicle.City en el backend.
export const CITY_FILTER_MAX = 80;

// Filtros del catálogo y de la búsqueda (?tipo=&ciudad=). Un valor inválido se ignora sin error,
// igual que la moneda. La ciudad se recorta; vacía o de más de 80 caracteres, no filtra.
export function parseVehicleFilters(params: URLSearchParams): {
  type: VehicleType | undefined;
  city: string | undefined;
} {
  const slug = z
    .enum(Object.keys(VEHICLE_TYPE_SLUGS) as [VehicleTypeSlug])
    .safeParse(params.get("tipo"));
  const city = z
    .string()
    .trim()
    .min(1)
    .max(CITY_FILTER_MAX)
    .safeParse(params.get("ciudad") ?? "");
  return {
    type: slug.success ? VEHICLE_TYPE_SLUGS[slug.data] : undefined,
    city: city.success ? city.data : undefined,
  };
}

export const pageParam = (params: URLSearchParams, key = "pagina") =>
  z.coerce.number().int().min(1).catch(1).parse(params.get(key));

// Errores de un safeParse por campo (el primero de cada uno).
export function fieldErrors<T extends z.ZodType>(
  schema: T,
  values: unknown,
): Partial<Record<string, string>> {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const errors: Partial<Record<string, string>> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    errors[key] ??= issue.message;
  }
  return errors;
}

// Mismo límite por defecto que el backend (Documents__MaxFileSizeBytes = 10 MB).
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const documentSchema = z
  .instanceof(File, { message: "Elige un archivo." })
  .refine((f) => f.size > 0, "El archivo está vacío.")
  .refine((f) => f.size <= MAX_DOCUMENT_BYTES, "El archivo pasa de 10 MB.")
  .refine(
    (f) => f.name.length <= 255,
    "El nombre del archivo es demasiado largo.",
  );

// Licencia, matrícula, actas de entrega y devolución: fotos o PDF.
export const DOCUMENT_TYPES = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
} as const;
export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_TYPES).join(",");
export const DOCUMENT_FORMATS_LABEL = `${Object.values(DOCUMENT_TYPES).join(", ")} · hasta 10 MB`;

export const typedDocumentSchema = documentSchema.refine(
  (f) => f.type in DOCUMENT_TYPES,
  "Solo se admiten PDF, JPG, PNG o WebP.",
);

// Fotos de vehículos: solo imágenes, mismo límite de 10 MB.
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_ACCEPT = PHOTO_TYPES.join(",");
export const MAX_PHOTOS = 10;
export const photoSchema = documentSchema.refine(
  (f) => PHOTO_TYPES.includes(f.type),
  "Solo se admiten fotos JPG, PNG o WebP.",
);

// ---------- Bandeja de notificaciones ----------

export const NOTIFICATION_FILTERS = ["todas", "no-leidas", "leidas"] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

// ?filtro=todas|no-leidas|leidas&pagina=N. Un valor inválido se trata como "todas" y 1.
export function parseNotificationParams(params: URLSearchParams) {
  const filter = z
    .enum(NOTIFICATION_FILTERS)
    .catch("todas")
    .parse(params.get("filtro"));
  return { filter, page: pageParam(params) };
}

// ---------- Rango de los reportes (yyyy-MM-dd, en UTC) ----------

// Un día de calendario real (rechaza 2026-02-31): se comprueba con Date.UTC, sin hora local.
export const utcDaySchema = daySchema.refine((day) => {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
});

// ?desde=&hasta= de los reportes. En la interfaz "hasta" es inclusivo, así que desde <= hasta.
export const reportRangeSchema = z
  .object({ from: utcDaySchema, to: utcDaySchema })
  .refine((r) => r.from <= r.to, {
    path: ["to"],
    message: "La fecha final debe ser igual o posterior a la inicial.",
  });

// ---------- Auditoría: query string de /admin/auditoria ----------

const guidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

// Slugs en español de la URL ↔ entityType de la API.
export const AUDIT_TYPE_SLUGS = {
  usuario: "User",
  solicitud: "PermissionRequest",
  documento: "Document",
} as const;
export type AuditTypeSlug = keyof typeof AUDIT_TYPE_SLUGS;

export const auditTypeSlug = (entityType: string) =>
  (Object.keys(AUDIT_TYPE_SLUGS) as AuditTypeSlug[]).find(
    (slug) => AUDIT_TYPE_SLUGS[slug] === entityType,
  );

const AUDIT_ACTION_MAX = 100;

// Nombre del parámetro → texto del aviso si su valor no sirve.
const AUDIT_PARAM_LABEL: Record<string, string> = {
  usuario: "la persona",
  tipo: "el tipo",
  entidad: "la entidad",
  accion: "la acción",
  registro: "el registro",
};

// ?usuario=<guid>&tipo=usuario|solicitud|documento&entidad=<guid>&accion=<texto>
// &desde=yyyy-MM-dd&hasta=yyyy-MM-dd&pagina=N&registro=<guid>
// Un valor inválido se descarta (y se avisa) en vez de mandarlo a la API. Si desde > hasta, se
// intercambian. Las fechas inválidas las descarta el selector de rango (useDayRange).
export function parseAuditParams(params: URLSearchParams) {
  const invalid: string[] = [];
  const read = <T>(key: string, schema: z.ZodType<T>) => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === "") return undefined;
    const parsed = schema.safeParse(raw.trim());
    if (!parsed.success) invalid.push(key);
    return parsed.success ? parsed.data : undefined;
  };

  const userId = read("usuario", guidSchema);
  const type = read("tipo", z.enum(["usuario", "solicitud", "documento"]));
  const entityId = read("entidad", guidSchema);
  const action = read("accion", z.string().max(AUDIT_ACTION_MAX));
  const entryId = read("registro", guidSchema);

  let from = utcDaySchema.safeParse(params.get("desde")).data;
  let to = utcDaySchema.safeParse(params.get("hasta")).data;
  // El rango va completo o no va: un extremo suelto no es un rango del selector.
  if (!from || !to) from = to = undefined;
  else if (from > to) [from, to] = [to, from];

  return {
    filters: {
      userId: userId?.toLowerCase(),
      entityType: type ? AUDIT_TYPE_SLUGS[type] : undefined,
      entityId: entityId?.toLowerCase(),
      action,
      from,
      to,
    },
    page: pageParam(params),
    entryId: entryId?.toLowerCase() ?? null,
    // Parámetros descartados y cómo nombrarlos en el aviso.
    invalid: invalid.map((key) => ({ key, label: AUDIT_PARAM_LABEL[key] })),
  };
}
