import { AnimatePresence, m } from "motion/react";
import { WifiOff } from "lucide-react";

import { useOnline } from "@/hooks/useOnline";

// Franja superior "Sin conexión" mientras el navegador no tiene red. Encima del header.
// El sondeo de notificaciones usa el mismo dato para pausarse mientras se ve.
export default function OfflineBanner() {
  const online = useOnline();
  return (
    <AnimatePresence>
      {!online && (
        <m.div
          role="status"
          initial={{ y: "-100%" }}
          animate={{ y: 0 }}
          exit={{ y: "-100%" }}
          transition={{ type: "spring", bounce: 0, duration: 0.35 }}
          className="fixed inset-x-0 top-0 z-60 flex items-center justify-center gap-2 bg-foreground px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-[13px] font-semibold text-background"
        >
          <WifiOff className="size-4" strokeWidth={2} />
          Sin conexión. Revisa tu red; lo que cargues fallará hasta que vuelva.
        </m.div>
      )}
    </AnimatePresence>
  );
}
