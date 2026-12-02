import { useQuery } from "@tanstack/react-query";

import { listCities } from "@/api/wheelby.api";
import { queryKeys } from "@/lib/query-keys";

// RF-CAT-02: los 158 municipios (GET /cities). El catálogo no cambia: se pide una vez por sesión.
export function useMunicipalities() {
  return useQuery({
    queryKey: queryKeys.cities,
    queryFn: listCities,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}
