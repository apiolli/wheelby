import { QueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";

import { ERROR_CODES, errorCode } from "@/api/errors";
import { queryKeys } from "@/lib/query-keys";

const NO_RETRY_CODES: string[] = [
  ERROR_CODES.exchangeRateMissingKey,
  ERROR_CODES.exchangeRateRejectedKey,
];

// Vive mientras viva la pestaña. Sus claves no llevan el id del usuario: al cambiar de sesión
// se vacía con resetSessionCache (ver session.store.ts).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Un 4xx no mejora reintentando (sesión, permisos, validación); un fallo de red, quizá sí.
      // Tampoco el 503 de la API externa sin clave: es configuración, no un fallo pasajero.
      retry: (count, error) =>
        count < 2 &&
        !(isAxiosError(error) && (error.response?.status ?? 500) < 500) &&
        !NO_RETRY_CODES.includes(errorCode(error) ?? ""),
    },
  },
});

// Las fotos se guardan en la caché como URL blob (usePhoto): hay que liberarlas antes de soltarlas.
function revokePhotoUrls() {
  for (const [, url] of queryClient.getQueriesData<string>({
    queryKey: queryKeys.photo("").slice(0, 1),
  }))
    if (url) URL.revokeObjectURL(url);
}

// Borra todo lo de la sesión anterior: consultas en curso, datos cacheados y mutaciones.
export async function resetSessionCache() {
  await queryClient.cancelQueries();
  revokePhotoUrls();
  queryClient.clear(); // vacía QueryCache y MutationCache
}
