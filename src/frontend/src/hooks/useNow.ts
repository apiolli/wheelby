import { useSyncExternalStore } from "react";

// Hora actual que avanza cada `stepMs` (por defecto, un minuto): para textos relativos como
// "Actualizado hace 1 min" sin leer el reloj durante el render.
export function useNow(stepMs = 60_000) {
  const tick = useSyncExternalStore(
    (notify) => {
      const id = setInterval(notify, stepMs);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / stepMs),
    () => 0,
  );
  return tick * stepMs;
}
