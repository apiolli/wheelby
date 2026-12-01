import { m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import { STAGGER_ITEM, STAGGER_LIST } from "@/lib/motion";
import type { PermissionRequestsReportRow } from "@/types/types";
import { byMonth, totalsByStatus } from "../permissions";
import { formatPeriod } from "../range";

const GROW = { duration: 0.6, ease: [0.22, 1, 0.36, 1] } as const;
// Ancho mínimo de un segmento: que quepa su número.
const SEGMENT_MIN_REM = 1.75;

// Una barra por mes, segmentada por estado. El largo total es proporcional al mes con más
// solicitudes; cada segmento lleva su número y la leyenda dice qué color es cada estado.
export default function PermissionMonthBars({
  rows,
}: {
  rows: PermissionRequestsReportRow[];
}) {
  const reduce = useReducedMotion();
  const months = byMonth(rows);
  const max = Math.max(...months.map((month) => month.total), 0);
  const legend = totalsByStatus(rows).filter((s) => s.count > 0);

  return (
    <div className="grid gap-5">
      <ul
        aria-label="Leyenda"
        className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-muted-foreground"
      >
        {legend.map(({ group }) => (
          <li key={group.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-sm", group.bar)}
            />
            {group.label}
          </li>
        ))}
      </ul>

      <m.ul
        {...(reduce ? {} : STAGGER_LIST)}
        aria-label="Solicitudes por mes"
        className="grid gap-4"
      >
        {months.map((month) => {
          const pct = max > 0 ? (month.total / max) * 100 : 0;
          const minWidth = `${month.segments.length * SEGMENT_MIN_REM}rem`;
          const summary = month.segments
            .map((s) => `${s.count} ${s.group.label.toLowerCase()}`)
            .join(", ");
          return (
            <m.li
              key={month.period}
              {...(reduce ? {} : STAGGER_ITEM)}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[5.5rem_minmax(0,1fr)]"
            >
              <span className="text-[13.5px] font-semibold">
                {formatPeriod(month.period)}
              </span>
              <div className="flex items-center gap-2.5">
                <m.div
                  role="img"
                  aria-label={`${formatPeriod(month.period)}: ${month.total} en total (${summary})`}
                  className="flex h-7 overflow-hidden rounded-lg"
                  style={{ width: `max(${minWidth}, ${pct}%)` }}
                  // Crece desde la izquierda recortando, sin deformar los números.
                  initial={reduce ? false : { clipPath: "inset(0 100% 0 0)" }}
                  animate={{ clipPath: "inset(0 0% 0 0)" }}
                  transition={reduce ? { duration: 0 } : GROW}
                >
                  {month.segments.map((s) => (
                    <span
                      key={s.group.key}
                      className={cn(
                        "grid min-w-7 place-items-center border-r-2 border-background text-[12px] font-bold tabular-nums last:border-r-0",
                        s.group.bar,
                      )}
                      style={{ flex: `${s.count} 1 0%` }}
                    >
                      {s.count}
                    </span>
                  ))}
                </m.div>
                <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                  {month.total}
                </span>
              </div>
            </m.li>
          );
        })}
      </m.ul>
    </div>
  );
}
