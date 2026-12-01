import type { ReactNode } from "react";
import { m, useReducedMotion } from "motion/react";

import { STAGGER_ITEM, STAGGER_LIST } from "@/lib/motion";

export interface BarItem {
  id: string;
  label: ReactNode;
  value: number;
  // El valor en texto, siempre visible: el color nunca es la única señal.
  valueText: string;
  // Datos secundarios debajo de la barra (reservas, días…).
  details?: ReactNode;
}

const GROW = { duration: 0.6, ease: [0.22, 1, 0.36, 1] } as const;

// Barras horizontales propias (sin librería): ancho = valor / máximo. Entran escalonadas y
// crecen desde la izquierda; con movimiento reducido aparecen ya completas.
export default function BarList({
  items,
  label,
}: {
  items: BarItem[];
  // Nombre accesible de la lista ("Ingresos por vehículo").
  label: string;
}) {
  const reduce = useReducedMotion();
  const max = Math.max(...items.map((i) => i.value), 0);

  return (
    <m.ul
      {...(reduce ? {} : STAGGER_LIST)}
      aria-label={label}
      className="grid gap-5"
    >
      {items.map((item) => {
        const pct = max > 0 ? (item.value / max) * 100 : 0;
        return (
          <m.li key={item.id} {...(reduce ? {} : STAGGER_ITEM)}>
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 text-[14px]">{item.label}</div>
              <span className="shrink-0 text-[14px] font-bold tabular-nums">
                {item.valueText}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary"
            >
              <m.div
                className="h-full rounded-full bg-primary"
                initial={reduce ? false : { width: 0 }}
                animate={{
                  width: `${Math.max(pct, item.value > 0 ? 1.5 : 0)}%`,
                }}
                transition={reduce ? { duration: 0 } : GROW}
              />
            </div>
            {item.details && (
              <div className="mt-1.5 text-[12.5px] text-muted-foreground">
                {item.details}
              </div>
            )}
          </m.li>
        );
      })}
    </m.ul>
  );
}
