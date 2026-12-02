import { m } from "motion/react";
import { LayoutGrid } from "lucide-react";
import { cn } from "cn";

import {
  VEHICLE_TYPE_ICON,
  VEHICLE_TYPE_LABEL,
  VEHICLE_TYPES,
} from "@/lib/labels";
import { SEGMENT_SPRING } from "@/lib/motion";
import type { VehicleType } from "@/types/types";

// Fila de tipos bajo el header (solo escritorio), al estilo de las categorías de Airbnb: ícono y
// etiqueta; el activo lleva un subrayado que se desliza (layoutId).
export default function TypeBar({
  value,
  onChange,
  className,
}: {
  value: VehicleType | undefined;
  onChange: (type: VehicleType | undefined) => void;
  className?: string;
}) {
  const options: { type: VehicleType | undefined; label: string }[] = [
    { type: undefined, label: "Todos" },
    ...VEHICLE_TYPES.map((type) => ({ type, label: VEHICLE_TYPE_LABEL[type] })),
  ];

  return (
    <nav
      aria-label="Tipo de vehículo"
      className={cn(
        "hidden gap-8 border-b border-border-soft md:flex",
        className,
      )}
    >
      {options.map(({ type, label }) => {
        const active = value === type;
        const Icon = type ? VEHICLE_TYPE_ICON[type] : LayoutGrid;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(type)}
            className={cn(
              "relative flex flex-col items-center gap-1.5 rounded-lg pt-1 pb-3 text-[12.5px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-6" strokeWidth={active ? 1.9 : 1.5} />
            {label}
            {active && (
              <m.span
                layoutId="type-bar"
                aria-hidden="true"
                transition={SEGMENT_SPRING}
                className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-foreground"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
