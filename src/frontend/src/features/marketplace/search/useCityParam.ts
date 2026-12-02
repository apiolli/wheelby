import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

import { toApiError } from "@/api/errors";
import { useMunicipalities } from "@/hooks/useMunicipalities";
import { findMunicipality } from "@/lib/text";

// RF-CAT-02: ?ciudad= de la URL frente al catálogo de municipios.
// - Si coincide con un municipio (sin tildes ni mayúsculas), se reescribe con el nombre oficial.
// - Si no coincide, decide la API, que además conoce los alias ("santiago" → Santiago de los
//   Caballeros): un 400 en city quita el parámetro con replace y avisa una vez. Se decide con el
//   estado y el campo del error, nunca con el texto.
// Mientras la lista no carga, el parámetro se respeta tal cual.
export function useCityParam(city: string | undefined, error: unknown) {
  const [, setParams] = useSearchParams();
  const cities = useMunicipalities();
  const apiError = error ? toApiError(error) : null;
  const rejected =
    Boolean(city) && apiError?.status === 400 && Boolean(apiError.fields.city);
  const official =
    city && cities.data ? findMunicipality(cities.data, city)?.name : undefined;
  const rename = official && official !== city ? official : undefined;

  useEffect(() => {
    if (!rejected && !rename) return;
    if (rejected)
      toast("No conocemos ese municipio; mostramos todos.", {
        id: "city-unknown",
        duration: 5000,
      });
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (rename) next.set("ciudad", rename);
        else next.delete("ciudad");
        next.delete("pagina");
        return next;
      },
      { replace: true },
    );
  }, [rejected, rename, setParams]);

  return rejected;
}
