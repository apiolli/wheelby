import { m } from "motion/react";
import { ChevronLeft, IdCard } from "lucide-react";
import { Link, useLocation } from "react-router";

import { buttonVariants } from "@/components/ui/button";
import { useLatestRequest } from "@/hooks/usePermissions";
import { ENTER } from "@/lib/motion";
import { RESERVE_VEHICLE } from "@/lib/permissions";

// RF-VER-05: reservar exige la cuenta verificada. En lugar del formulario se muestra esta tarjeta,
// con el estado de la solicitud si existe y el camino a /perfil/verificacion, que vuelve aquí.
export default function VerifyAccountCard({ back }: { back: string }) {
  const { pathname, search } = useLocation();
  const { request } = useLatestRequest(RESERVE_VEHICLE);
  const volver = encodeURIComponent(pathname + search);

  const status =
    request?.status === "Pending"
      ? "Tus documentos están en revisión. Te avisaremos cuando un administrador los revise."
      : request?.status === "Rejected"
        ? `Rechazada${request.rejectionReason ? `: ${request.rejectionReason}` : "."}`
        : "Sube tu cédula y tu licencia de conducir. Un administrador las revisa.";

  return (
    <m.div
      {...ENTER}
      className="grid justify-items-center gap-4 rounded-[20px] border border-border p-10 text-center"
    >
      <span className="grid size-14 place-items-center rounded-full bg-highlight-soft text-highlight-strong">
        <IdCard className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="text-xl font-bold tracking-tight">
        Verifica tu cuenta para reservar
      </h1>
      <p className="max-w-100 text-[14.5px] text-muted-foreground">{status}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link
          to={`/perfil/verificacion?volver=${volver}`}
          className={buttonVariants({ size: "lg", className: "rounded-full" })}
        >
          {request?.status === "Pending"
            ? "Ver mi verificación"
            : "Verificar mi cuenta"}
        </Link>
        <Link
          to={back}
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "rounded-full",
          })}
        >
          <ChevronLeft /> Volver a la ficha
        </Link>
      </div>
      <Link
        to="/politicas#reservas"
        className="text-[13px] font-semibold underline underline-offset-2"
      >
        Por qué pedimos verificar la cuenta
      </Link>
    </m.div>
  );
}
