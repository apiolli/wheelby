import { useId } from "react";
import { MapPin } from "lucide-react";
import { cn } from "cn";

import { Input } from "@/components/ui/input";
import { CITY_FILTER_MAX } from "@/lib/schemas";
import { useCitySuggestions } from "../citySuggestions";

// Campo de ciudad con sugerencias (las ciudades de los resultados ya cargados) y la nota de
// coincidencia exacta. Lo usan el chip "Ciudad" y la búsqueda en móvil.
export default function CityField({
  value,
  onChange,
  onPick,
  autoFocus,
}: {
  value: string;
  onChange: (city: string) => void;
  // Elegir una sugerencia (además de escribirla en el campo).
  onPick?: (city: string) => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const suggestions = useCitySuggestions();
  const q = value.trim().toLowerCase();
  const visible = suggestions
    .filter((c) => !q || c.toLowerCase().includes(q))
    .slice(0, 8);

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="sr-only">
        Ciudad
      </label>
      <div className="relative">
        <MapPin
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.8}
        />
        <Input
          id={id}
          autoFocus={autoFocus}
          value={value}
          maxLength={CITY_FILTER_MAX}
          placeholder="Ej.: Santiago"
          aria-describedby={`${id}-note`}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 rounded-full pl-10"
        />
      </div>
      <p id={`${id}-note`} className="px-1 text-[12.5px] text-muted-foreground">
        Escribe la ciudad tal como la publicó el anfitrión.
      </p>
      {visible.length > 0 && (
        <div>
          <p className="mb-1.5 px-1 text-[12px] font-semibold text-muted-foreground">
            En los resultados
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {visible.map((city) => (
              <li key={city}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(city);
                    onPick?.(city);
                  }}
                  className={cn(
                    "h-8 rounded-full border px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    city.toLowerCase() === q
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border hover:border-foreground",
                  )}
                >
                  {city}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
