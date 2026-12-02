import { useEffect } from "react";
import { useSearchParams } from "react-router";

import { reportRangeSchema, utcDaySchema } from "@/lib/schemas";
import { showToast } from "@/stores/session.store";

// Rango de días en la URL, compartido por los reportes (RF-REP-05) y la auditoría (RF-AUD-07).
//
// - En la URL: ?desde=yyyy-MM-dd&hasta=yyyy-MM-dd. En la interfaz "hasta" es INCLUSIVO (lo que
//   la persona espera: "del 1 al 30 de noviembre" incluye el 30).
// - /reports interpreta [from, to) en UTC, con "to" EXCLUSIVO: los reportes envían
//   to = hasta + 1 día (toApiRange). /admin/audit recibe los dos extremos inclusivos, tal cual.
// - Toda la aritmética se hace sobre la cadena yyyy-MM-dd con Date.UTC, nunca con la hora
//   local: en UTC-4, new Date("2026-11-01") ya es el 31 de octubre.

export interface DayRange {
  // yyyy-MM-dd, ambos inclusivos.
  from: string;
  to: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

const toDay = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

const parts = (day: string) => day.split("-").map(Number);

// Día siguiente (o n días después) sobre la cadena, en UTC.
export function addUtcDays(day: string, n: number) {
  const [y, m, d] = parts(day);
  return toDay(new Date(Date.UTC(y, m - 1, d + n)));
}

// Primer día del mes que está `offset` meses antes o después del de `day`.
const monthStart = (day: string, offset = 0) => {
  const [y, m] = parts(day);
  return toDay(new Date(Date.UTC(y, m - 1 + offset, 1)));
};
const monthEnd = (day: string, offset = 0) =>
  addUtcDays(monthStart(day, offset + 1), -1);

// Hoy en UTC: los reportes cuentan en UTC (la nota "Fechas en UTC" lo dice en pantalla).
export const todayUtc = () => toDay(new Date());

// Catálogo de atajos. Cada pantalla elige cuáles muestra (RangeConfig).
export type RangePreset =
  | "hoy"
  | "ultimos-7-dias"
  | "este-mes"
  | "mes-pasado"
  | "ultimos-3-meses"
  | "este-anio"
  | "todo"
  | "personalizado";

// Los atajos que son un rango concreto ("todo" no manda fechas).
export type FixedPreset = Exclude<RangePreset, "todo" | "personalizado">;

export const PRESET_LABEL: Record<RangePreset, string> = {
  hoy: "Hoy",
  "ultimos-7-dias": "Últimos 7 días",
  "este-mes": "Este mes",
  "mes-pasado": "Mes pasado",
  "ultimos-3-meses": "Últimos 3 meses",
  "este-anio": "Este año",
  todo: "Todo el historial",
  personalizado: "Personalizado",
};

// Los atajos de meses son meses completos, para que las barras por mes no queden a medias.
export function presetRange(preset: FixedPreset): DayRange {
  const today = todayUtc();
  switch (preset) {
    case "hoy":
      return { from: today, to: today };
    case "ultimos-7-dias":
      return { from: addUtcDays(today, -6), to: today };
    case "este-mes":
      return { from: monthStart(today), to: monthEnd(today) };
    case "mes-pasado":
      return { from: monthStart(today, -1), to: monthEnd(today, -1) };
    case "ultimos-3-meses":
      return { from: monthStart(today, -2), to: monthEnd(today) };
    case "este-anio":
      return {
        from: `${today.slice(0, 4)}-01-01`,
        to: `${today.slice(0, 4)}-12-31`,
      };
  }
}

// Qué ofrece el selector en cada pantalla.
export interface RangeConfig {
  // Atajos visibles, en orden. "todo" solo si allowAll.
  presets: Exclude<RangePreset, "personalizado">[];
  // Valor sin parámetros en la URL, y al que se vuelve si el rango no es válido.
  defaultPreset: Exclude<RangePreset, "personalizado">;
  // "Todo el historial": la URL queda sin desde ni hasta y no se mandan fechas.
  allowAll: boolean;
  // Si desde > hasta, se intercambian en vez de tratarlo como inválido.
  swapReversed?: boolean;
}

// Reportes: los atajos de siempre y "Este año" por defecto.
export const REPORT_RANGE = {
  presets: ["este-mes", "mes-pasado", "ultimos-3-meses", "este-anio"],
  defaultPreset: "este-anio",
  allowAll: false,
} as const satisfies RangeConfig;

// Auditoría: días sueltos y "Todo el historial" por defecto.
export const AUDIT_RANGE = {
  presets: ["todo", "hoy", "ultimos-7-dias", "este-mes"],
  defaultPreset: "todo",
  allowAll: true,
  swapReversed: true,
} as const satisfies RangeConfig;

const defaultRange = (config: RangeConfig) =>
  config.defaultPreset === "todo" ? null : presetRange(config.defaultPreset);

export function matchPreset(
  range: DayRange | null,
  config: RangeConfig,
): RangePreset {
  if (range === null) return "todo";
  return (
    config.presets.find((p) => {
      if (p === "todo") return false;
      const r = presetRange(p);
      return r.from === range.from && r.to === range.to;
    }) ?? "personalizado"
  );
}

// Reportes: lo que se envía a /reports, con "to" exclusivo. No vive en el selector: la
// auditoría manda desde y hasta tal cual (allí los dos extremos son inclusivos).
export const toApiRange = (range: DayRange) => ({
  from: range.from,
  to: addUtcDays(range.to, 1),
});

export interface DayRangeState<R> {
  range: R;
  preset: RangePreset;
  // null: "Todo el historial" (quita desde y hasta de la URL).
  setRange: (next: DayRange | null) => void;
}

// Lee y escribe el rango de la URL (?desde=&hasta=, "hasta" inclusivo). Sin parámetros: el
// defaultPreset. Con un rango inválido: el defaultPreset, un toast y la URL limpia. Con
// swapReversed, desde > hasta se intercambia en la URL.
export function useDayRange(
  config: RangeConfig & { allowAll: false },
): DayRangeState<DayRange>;
export function useDayRange(
  config: RangeConfig,
): DayRangeState<DayRange | null>;
export function useDayRange(
  config: RangeConfig,
): DayRangeState<DayRange | null> {
  const [params, setParams] = useSearchParams();
  const rawFrom = params.get("desde");
  const rawTo = params.get("hasta");
  const present = rawFrom !== null || rawTo !== null;

  const from = utcDaySchema.safeParse(rawFrom);
  const to = utcDaySchema.safeParse(rawTo);
  const reversed =
    Boolean(config.swapReversed) &&
    from.success &&
    to.success &&
    from.data > to.data;
  const parsed = reversed
    ? { success: true as const, data: { from: to.data!, to: from.data! } }
    : reportRangeSchema.safeParse({ from: rawFrom, to: rawTo });
  const invalid = present && !parsed.success;
  const range = parsed.success ? parsed.data : defaultRange(config);
  const defaultLabel = PRESET_LABEL[config.defaultPreset].toLowerCase();

  useEffect(() => {
    if (!invalid && !reversed) return;
    if (invalid)
      showToast(`El rango de fechas no es válido. Mostramos ${defaultLabel}.`);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        const swapFrom = current.get("hasta");
        const swapTo = current.get("desde");
        if (reversed && swapFrom && swapTo) {
          next.set("desde", swapFrom);
          next.set("hasta", swapTo);
        } else {
          next.delete("desde");
          next.delete("hasta");
        }
        return next;
      },
      { replace: true },
    );
  }, [invalid, reversed, defaultLabel, setParams]);

  const setRange = (next: DayRange | null) =>
    setParams((current) => {
      const p = new URLSearchParams(current);
      if (next === null) {
        p.delete("desde");
        p.delete("hasta");
      } else {
        p.set("desde", next.from);
        p.set("hasta", next.to);
      }
      // Cambiar el período vuelve a la primera página (si la pantalla pagina).
      p.delete("pagina");
      return p;
    });

  return { range, preset: matchPreset(range, config), setRange };
}

// "nov. 2026" a partir de "2026-11", en UTC (con la hora local, en UTC-4 se vería octubre).
const MONTH_SHORT = new Intl.DateTimeFormat("es-DO", {
  month: "short",
  timeZone: "UTC",
});
export function formatPeriod(period: string) {
  const [y, m] = parts(period);
  const month = MONTH_SHORT.format(new Date(Date.UTC(y, m - 1, 1))).replace(
    ".",
    "",
  );
  return `${month}. ${y}`;
}

// "1 ene – 31 dic 2026" para un rango de días (sin hora: no depende de la zona).
const DAY_MONTH = new Intl.DateTimeFormat("es-DO", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayText = (day: string, withYear: boolean) => {
  const [y, m, d] = parts(day);
  const text = DAY_MONTH.format(new Date(Date.UTC(y, m - 1, d))).replace(
    ".",
    "",
  );
  return withYear ? `${text} ${y}` : text;
};
export function formatDayRange({ from, to }: DayRange) {
  if (from === to) return dayText(from, true);
  return `${dayText(from, from.slice(0, 4) !== to.slice(0, 4))} – ${dayText(to, true)}`;
}
