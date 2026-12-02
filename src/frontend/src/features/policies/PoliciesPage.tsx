import { useEffect } from "react";
import { m } from "motion/react";
import { BadgeCheck, IdCard } from "lucide-react";
import { Link, useLocation } from "react-router";

import { buttonVariants } from "@/components/ui/button";
import Footer from "@/features/marketplace/catalog/components/Footer";
import Logo from "@/features/marketplace/header/Logo";
import { HOST_TERMS, HOST_TERMS_VERSION } from "@/features/profile/host-terms";
import { ENTER } from "@/lib/motion";
import { AppLayout } from "@/router/pages";
import { useSession } from "@/stores/session.store";

// T4: políticas de reservas (#reservas) y de anfitriones (#anfitriones). Pública, como Términos y
// Privacidad: con sesión, el layout normal; sin ella, un header simple.
export default function PoliciesPage() {
  const status = useSession((s) => s.status);
  const page = <PoliciesContent />;

  if (status === "authenticated") return <AppLayout>{page}</AppLayout>;
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border-soft bg-background">
        <div className="flex h-18 items-center justify-between px-gutter">
          <Logo variant="responsive" to="/auth/login" />
          {status === "anonymous" && (
            <Link
              to="/auth/login"
              className={buttonVariants({
                variant: "outline",
                className: "h-11 rounded-full px-5",
              })}
            >
              Iniciar sesión
            </Link>
          )}
        </div>
      </header>
      {page}
      <Footer />
    </>
  );
}

function PoliciesContent() {
  const { hash } = useLocation();

  useEffect(() => {
    document.title = "Políticas · Wheelby";
  }, []);

  // Las anclas (#reservas, #anfitriones) funcionan también al llegar desde otra página.
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <main className="px-gutter pt-8 pb-16">
      <m.div {...ENTER} className="mx-auto grid max-w-180 gap-12">
        <header>
          <h1 className="text-[30px] leading-tight font-bold tracking-tight">
            Políticas
          </h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Qué pedimos para reservar y para publicar vehículos en Wheelby.
          </p>
          <nav
            aria-label="Secciones"
            className="mt-4 flex gap-4 text-[14px] font-semibold"
          >
            <a href="#reservas" className="underline underline-offset-2">
              Política de reservas
            </a>
            <a href="#anfitriones" className="underline underline-offset-2">
              Política de anfitriones
            </a>
          </nav>
        </header>

        <section
          id="reservas"
          aria-labelledby="reservas-title"
          className="scroll-mt-24"
        >
          <h2
            id="reservas-title"
            className="flex items-center gap-2 text-xl font-bold tracking-tight"
          >
            <IdCard
              className="size-5 text-highlight-strong"
              aria-hidden="true"
            />
            Política de reservas
          </h2>
          <div className="mt-3 grid gap-3 text-[15px] leading-relaxed">
            <p>
              Para reservar un vehículo verificamos tu{" "}
              <strong>identidad</strong> y tu{" "}
              <strong>licencia de conducir</strong>. Así cada anfitrión sabe que
              entrega su vehículo a una persona real que puede manejarlo.
            </p>
            <p>Desde tu perfil, en “Verificación”, envías:</p>
            <ul className="list-disc pl-6">
              <li>tu cédula de identidad, por ambas caras;</li>
              <li>tu licencia de conducir vigente.</li>
            </ul>
            <p>
              Cada archivo puede ser PDF, JPG o PNG, de hasta 10 MB. Un
              administrador de Wheelby los revisa y aprueba la verificación si
              están completos y legibles.
            </p>
            <p>
              Si la rechaza, verás el motivo en tu perfil y podrás corregir los
              documentos y enviarlos otra vez.
            </p>
            <p>
              Tus documentos solo los ven tú y los administradores de Wheelby.
            </p>
          </div>
        </section>

        <section
          id="anfitriones"
          aria-labelledby="anfitriones-title"
          className="scroll-mt-24"
        >
          <h2
            id="anfitriones-title"
            className="flex items-center gap-2 text-xl font-bold tracking-tight"
          >
            <BadgeCheck
              className="size-5 text-highlight-strong"
              aria-hidden="true"
            />
            Política de anfitriones
          </h2>
          <div className="mt-3 grid gap-3 text-[15px] leading-relaxed">
            <p>Para pedir ser anfitrión hace falta cumplir tres requisitos:</p>
            <ol className="list-decimal pl-6">
              <li>tener la cuenta verificada (ver la política de reservas);</li>
              <li>adjuntar la matrícula del vehículo a tu nombre;</li>
              <li>aceptar los términos de anfitrión vigentes.</li>
            </ol>
            <p>
              Términos de anfitrión, versión{" "}
              <span className="font-semibold">{HOST_TERMS_VERSION}</span>:
            </p>
            <ol className="list-decimal rounded-xl border border-border py-3 pr-4 pl-9">
              {HOST_TERMS.map((t) => (
                <li key={t} className="py-1">
                  {t}
                </li>
              ))}
            </ol>
          </div>
        </section>
      </m.div>
    </main>
  );
}
