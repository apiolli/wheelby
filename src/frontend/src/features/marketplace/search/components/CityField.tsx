import { useId } from "react";

import MunicipalityPicker from "@/components/custom/MunicipalityPicker";

// Ciudad de la búsqueda: uno de los 158 municipios (RF-CAT-02), haya o no vehículos en él. Lo
// usan el chip "Ciudad" y la búsqueda en móvil.
export default function CityField({
  value,
  onChange,
  onPick,
  autoFocus,
}: {
  value: string;
  onChange: (city: string) => void;
  // Elegir un municipio de la lista (además de dejarlo en el campo).
  onPick?: (city: string) => void;
  autoFocus?: boolean;
}) {
  const id = useId();

  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="sr-only">
        Ciudad
      </label>
      <MunicipalityPicker
        id={id}
        value={value}
        autoFocus={autoFocus}
        onChange={(name) => {
          onChange(name);
          if (name) onPick?.(name);
        }}
        className="h-11 rounded-full"
      />
    </div>
  );
}
