import type { ReactNode } from "react";
import { m } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

import { STAGGER_ITEM, STAGGER_LIST } from "@/lib/motion";

export interface TotalCard {
  label: string;
  icon: LucideIcon;
  // Fondo y trazo del ícono.
  tone: string;
  // El número ya animado (AnimatedAmount o CountUp).
  value: ReactNode;
}

// Fila de tarjetas de totales de un reporte.
export default function TotalCards({
  cards,
  className,
}: {
  cards: TotalCard[];
  className?: string;
}) {
  return (
    <m.ul
      {...STAGGER_LIST}
      className={cn("grid gap-3 sm:grid-cols-3 sm:gap-4", className)}
    >
      {cards.map(({ label, icon: Icon, tone, value }) => (
        <m.li
          key={label}
          {...STAGGER_ITEM}
          className="flex items-center gap-4 rounded-2xl border border-border-soft bg-background p-4 sm:flex-col sm:items-start sm:p-5"
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              tone,
            )}
          >
            <Icon className="size-5" strokeWidth={1.8} />
          </span>
          <span className="min-w-0">
            <span className="block text-[26px] leading-none font-bold tracking-tight tabular-nums sm:text-[30px]">
              {value}
            </span>
            <span className="mt-1.5 block text-[13.5px] text-muted-foreground">
              {label}
            </span>
          </span>
        </m.li>
      ))}
    </m.ul>
  );
}
