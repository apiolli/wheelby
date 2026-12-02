import { LayoutGrid } from "lucide-react";
import { cn } from "cn";

import {
  VEHICLE_TYPE_ICON,
  VEHICLE_TYPE_LABEL,
  VEHICLE_TYPES,
} from "@/lib/labels";
import type { VehicleType } from "@/types/types";

// Las cinco opciones de tipo (y "Todos") como tarjetas pequeñas: ícono y etiqueta. El elegido,
// en primary-soft con borde teal. Lo usan el chip "Tipo" y la búsqueda en móvil.
export default function TypePicker({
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
    <div
      role="radiogroup"
      aria-label="Tipo de vehículo"
      className={cn("grid grid-cols-3 gap-2", className)}
    >
      {options.map(({ type, label }) => {
        const checked = value === type;
        const Icon = type ? VEHICLE_TYPE_ICON[type] : LayoutGrid;
        return (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(type)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              checked
                ? "border-primary bg-primary-soft text-primary"
                : "border-border hover:border-foreground",
            )}
          >
            <Icon className="size-5" strokeWidth={1.7} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
