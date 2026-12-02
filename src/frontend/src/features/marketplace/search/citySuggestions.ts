import { useQueryClient, type InfiniteData } from "@tanstack/react-query";

import type { PagedResult, Vehicle } from "@/types/types";

type AvailablePage = PagedResult<Vehicle>;
type Cached = AvailablePage | InfiniteData<AvailablePage> | undefined;

const itemsOf = (data: Cached) =>
  !data
    ? []
    : "pages" in data
      ? data.pages.flatMap((p) => p.items)
      : data.items;

// Ciudades distintas de los vehículos ya cargados SIN filtro de ciudad (catálogo y búsquedas que
// están en la caché). No pide nada a la API: no hay un endpoint que liste las ciudades.
export function useCitySuggestions() {
  const queryClient = useQueryClient();
  const seen = new Map<string, string>();
  for (const [key, data] of queryClient.getQueriesData<Cached>({
    queryKey: ["vehicles", "available"],
  })) {
    const query = key[2] as { city?: string } | undefined;
    if (query?.city) continue;
    for (const vehicle of itemsOf(data)) {
      const city = vehicle.city?.trim();
      if (city && !seen.has(city.toLowerCase()))
        seen.set(city.toLowerCase(), city);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "es"));
}
