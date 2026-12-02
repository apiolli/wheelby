import { useState, type ReactNode } from "react";
import { CalendarRange } from "lucide-react";
import { cn } from "cn";

import RangeCalendar, {
  type DayRange as CalendarRangeValue,
} from "@/components/custom/RangeCalendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  formatDayRange,
  PRESET_LABEL,
  presetRange,
  todayUtc,
  useDayRange,
  type RangeConfig,
} from "../range";

// El calendario no limita el pasado: los reportes y la auditoría miran hacia atrás.
const CALENDAR_MIN = "2020-01-01";

// Selector de período compartido por los reportes y la auditoría. Vive en la URL (?desde=&hasta=,
// "hasta" inclusivo); ver features/reports/range.ts.
// - config: atajos, valor por defecto y si existe "Todo el historial" (REPORT_RANGE, AUDIT_RANGE).
// - compact: versión más pequeña para el perfil.
// - note: la nota junto al rango ("Fechas en UTC" por defecto).
export default function RangePicker({
  config,
  compact,
  note = "Fechas en UTC",
  label = "Período del reporte",
}: {
  config: RangeConfig;
  compact?: boolean;
  note?: ReactNode;
  label?: string;
}) {
  const { range, preset, setRange } = useDayRange(config);
  const wide = useMediaQuery("(min-width: 640px)");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CalendarRangeValue>({
    from: null,
    to: null,
  });
  const complete = draft.from !== null && draft.to !== null;

  const pill = (active: boolean) =>
    cn(
      "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
      compact ? "h-8 px-3 text-[12.5px]" : "h-9 px-3.5 text-[13px]",
      active
        ? "border-foreground bg-foreground text-background"
        : "border-border bg-background text-foreground hover:border-foreground",
    );

  return (
    <div className={cn("grid", compact ? "gap-2" : "gap-3")}>
      <div
        role="group"
        aria-label={label}
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 sm:flex-wrap"
      >
        {config.presets.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={preset === p}
            onClick={() => setRange(p === "todo" ? null : presetRange(p))}
            className={pill(preset === p)}
          >
            {PRESET_LABEL[p]}
          </button>
        ))}
        <Popover
          open={open}
          onOpenChange={(next) => {
            if (next) setDraft(range ?? { from: null, to: null });
            setOpen(next);
          }}
        >
          <PopoverTrigger
            render={
              <button
                type="button"
                aria-pressed={preset === "personalizado"}
                className={pill(preset === "personalizado")}
              />
            }
          >
            <CalendarRange className="size-3.5" strokeWidth={2} />
            {PRESET_LABEL.personalizado}
          </PopoverTrigger>
          <PopoverContent className="w-[min(calc(100vw-2rem),40rem)] p-5">
            <RangeCalendar
              value={draft}
              onChange={setDraft}
              min={CALENDAR_MIN}
              months={wide ? 2 : 1}
              autoFocus
              initialDay={todayUtc()}
              allowSingleDay
            />
            <p className="mt-3 text-[12.5px] text-muted-foreground">
              Toca dos veces un día para elegir solo ese día.
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-border-soft pt-4">
              <p
                className="text-[13.5px] text-muted-foreground"
                aria-live="polite"
              >
                {complete
                  ? formatDayRange({ from: draft.from!, to: draft.to! })
                  : draft.from
                    ? "Elige el último día"
                    : "Elige el primer día"}
              </p>
              <Button
                className="rounded-full"
                disabled={!complete}
                onClick={() => {
                  setRange({ from: draft.from!, to: draft.to! });
                  setOpen(false);
                }}
              >
                Aplicar
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
        <span className="font-semibold text-foreground">
          {range ? formatDayRange(range) : PRESET_LABEL.todo}
        </span>
        <span aria-hidden="true">·</span>
        {note}
      </p>
    </div>
  );
}
