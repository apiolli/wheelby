import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

import { ERROR_CODES, errorCode, errorMessage } from "@/api/errors";
import type { Currency } from "@/lib/schemas";

// Sin clave de la API externa (o con una que el servicio rechaza), la búsqueda con otra moneda
// responde 503 con un code propio. En ese caso no se muestra un error de sección: se avisa una
// vez y se vuelve a DOP quitando ?moneda= de la URL. Se decide con el code, nunca con el texto.
export function useCurrencyFallback(error: unknown, currency: Currency) {
  const [, setParams] = useSearchParams();
  const code = errorCode(error);
  const blocked =
    currency !== "DOP" &&
    (code === ERROR_CODES.exchangeRateMissingKey ||
      code === ERROR_CODES.exchangeRateRejectedKey);
  const message = blocked ? errorMessage(error) : "";

  useEffect(() => {
    if (!blocked) return;
    toast(`${message} Mostramos los precios en DOP.`, {
      id: "currency-fallback",
      duration: 5000,
    });
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("moneda");
        return next;
      },
      { replace: true },
    );
  }, [blocked, message, setParams]);

  return blocked;
}
