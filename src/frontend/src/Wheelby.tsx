import { Suspense } from "react";
import { RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { isAxiosError } from "axios";

import { ERROR_CODES, errorCode } from "@/api/errors";

import Splash from "@/components/custom/Splash";
import { Toaster } from "@/components/ui/sonner";
import { router } from "./router/app.router";

const NO_RETRY_CODES: string[] = [
  ERROR_CODES.exchangeRateMissingKey,
  ERROR_CODES.exchangeRateRejectedKey,
];

const queryClient = new QueryClient({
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

export const Wheelby = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<Splash />}>
        <RouterProvider router={router} />
      </Suspense>
      <Toaster />
      <ReactQueryDevtools />
    </QueryClientProvider>
  );
};
