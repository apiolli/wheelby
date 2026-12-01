import { useEffect } from "react";
import { useSearchParams } from "react-router";

import { reportRangeSchema } from "@/lib/schemas";
import { showToast } from "@/stores/session.store";

// Rango de fechas de los reportes (RF-REP-05).
//
// - En la URL: ?desde=yyyy-MM-dd&hasta=yyyy-MM-dd. En la interfaz "hasta" es INCLUSIVO (lo que
//   la persona espera: "del 1 al 30 de noviembre" incluye el 30).
// - La API interpreta [from, to) en UTC, con "to" EXCLUSIVO. Por eso se envía to = hasta + 1 día.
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

export type RangePreset =
  "este-mes" | "mes-pasado" | "ultimos-3-meses" | "este-anio" | "personalizado";

export const PRESET_LABEL: Record<RangePreset, string> = {
  "este-mes": "Este mes",
  "mes-pasado": "Mes pasado",
  "ultimos-3-meses": "Últimos 3 meses",
  "este-anio": "Este año",
  personalizado: "Personalizado",
};

// Los atajos son meses completos, para que las barras por mes no queden a medias.
export function presetRange(preset: Exclude<RangePreset, "personalizado">) {
  const today = todayUtc();
  switch (preset) {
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

export const DEFAULT_PRESET = "este-anio" as const;

const PRESETS = [
  "este-mes",
  "mes-pasado",
  "ultimos-3-meses",
  "este-anio",
] as const;

export function matchPreset(range: DayRange): RangePreset {
  return (
    PRESETS.find((p) => {
      const r = presetRange(p);
      return r.from === range.from && r.to === range.to;
    }) ?? "personalizado"
  );
}

// Lo que se envía a la API: to exclusivo.
export const toApiRange = (range: DayRange) => ({
  from: range.from,
  to: addUtcDays(range.to, 1),
});

// Lee y escribe el rango en la URL. Sin parámetros: "Este año". Con un rango inválido: el valor
// por defecto, se avisa con un toast y se limpia la URL.
export function useReportRange() {
  const [params, setParams] = useSearchParams();
  const rawFrom = params.get("desde");
  const rawTo = params.get("hasta");
  const present = rawFrom !== null || rawTo !== null;
  const parsed = reportRangeSchema.safeParse({ from: rawFrom, to: rawTo });
  const invalid = present && !parsed.success;
  const range: DayRange = parsed.success
    ? parsed.data
    : presetRange(DEFAULT_PRESET);

  useEffect(() => {
    if (!invalid) return;
    showToast("El rango de fechas no es válido. Mostramos este año.");
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("desde");
        next.delete("hasta");
        return next;
      },
      { replace: true },
    );
  }, [invalid, setParams]);

  const setRange = (next: DayRange) =>
    setParams((current) => {
      const p = new URLSearchParams(current);
      p.set("desde", next.from);
      p.set("hasta", next.to);
      return p;
    });

  return {
    range,
    api: toApiRange(range),
    preset: matchPreset(range),
    setRange,
  };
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
