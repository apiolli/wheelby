import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { m } from "motion/react";
import {
  BadgeCheck,
  CircleAlert,
  Clock,
  FileText,
  IdCard,
  LoaderCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";

import { errorMessage, toApiError } from "@/api/errors";
import { requestPermission } from "@/api/wheelby.api";
import SectionHeading from "@/components/custom/SectionHeading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  useIsVerified,
  useLatestRequest,
  usePermissionDefinition,
} from "@/hooks/usePermissions";
import { formatDate } from "@/lib/format";
import { ENTER } from "@/lib/motion";
import { RESERVE_VEHICLE } from "@/lib/permissions";
import { safeReturnPath } from "@/lib/redirect";
import { showToast } from "@/stores/session.store";
import type { PermissionDefinition, PermissionRequest } from "@/types/types";
import DocumentSlot from "../components/DocumentSlot";

// RF-VER-01: verificar la cuenta (cédula y licencia) para poder reservar. El estado sale de los
// permisos concedidos y de la última solicitud de wheelby.reserve-vehicle; los documentos que se
// piden salen del catálogo, no están fijos aquí. ?volver= regresa a la reserva que la pidió.
export default function VerificationSection() {
  const [params] = useSearchParams();
  const back = safeReturnPath(params.get("volver"));
  const verification = useIsVerified();
  const latest = useLatestRequest(RESERVE_VEHICLE);
  const { definition, ...catalog } = usePermissionDefinition(RESERVE_VEHICLE);
  const request = latest.request;

  const loading =
    verification.isPending || latest.isPending || catalog.isPending;
  const failed = verification.error ?? latest.error ?? catalog.error;

  const backLink = back && (
    <Link
      to={back}
      className={buttonVariants({ size: "lg", className: "rounded-full" })}
    >
      Volver a tu reserva
    </Link>
  );

  return (
    <>
      <SectionHeading
        title="Verificación"
        description="Confirma tu identidad para poder reservar."
      />

      {loading ? (
        <div
          className="h-48 animate-pulse rounded-2xl bg-highlight-soft"
          aria-busy="true"
        />
      ) : failed ? (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{errorMessage(failed)}</AlertDescription>
        </Alert>
      ) : verification.verified ? (
        <StatusCard
          icon={BadgeCheck}
          badge={
            <Badge variant="default">
              <BadgeCheck className="text-highlight-strong" strokeWidth={2.2} />
              Cuenta verificada
            </Badge>
          }
          title="Tu cuenta está verificada."
          action={backLink}
        >
          {request?.resolvedAt && request.status !== "Rejected" && (
            <p>Aprobada el {formatDate(request.resolvedAt)}.</p>
          )}
          <p>Ya puedes reservar vehículos.</p>
        </StatusCard>
      ) : request?.status === "Pending" ? (
        <StatusCard
          icon={Clock}
          badge={<Badge variant="highlight">En revisión</Badge>}
          title="Estamos revisando tus documentos."
          action={backLink}
        >
          <p>
            Los enviaste el {formatDate(request.createdAt)}. Te avisaremos
            cuando un administrador los revise.
          </p>
          <SentFiles request={request} />
        </StatusCard>
      ) : !definition ? (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            La verificación no está disponible ahora. Inténtalo más tarde.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {request?.status === "Rejected" && (
            <Alert variant="destructive" className="mb-6">
              <CircleAlert />
              <AlertDescription>
                <p className="font-semibold">
                  Rechazamos tu verificación
                  {request.resolvedAt &&
                    ` el ${formatDate(request.resolvedAt)}`}
                  .
                </p>
                {request.rejectionReason && (
                  <p className="mt-1">Motivo: {request.rejectionReason}</p>
                )}
                <p className="mt-1">
                  Corrige los documentos y envíala otra vez.
                </p>
              </AlertDescription>
            </Alert>
          )}
          <VerificationForm
            key={request?.id ?? "nueva"}
            definition={definition}
            previous={request?.status === "Rejected" ? request : undefined}
          />
        </>
      )}
    </>
  );
}

function VerificationForm({
  definition,
  previous,
}: {
  definition: PermissionDefinition;
  previous?: PermissionRequest;
}) {
  const queryClient = useQueryClient();
  // Tras un rechazo, los documentos anteriores que todavía existen quedan elegidos.
  const [slots, setSlots] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(
      definition.requiredAttachments.map((r) => {
        const old = previous?.attachments.find(
          (a) => a.key === r.key && !a.missing,
        );
        return [r.key, old?.documentId ?? null];
      }),
    ),
  );

  const send = useMutation({
    mutationFn: () =>
      requestPermission(
        RESERVE_VEHICLE,
        Object.entries(slots).map(([key, documentId]) => ({
          key,
          documentId: documentId!,
        })),
      ),
    onSuccess: () => {
      showToast("Enviamos tus documentos. Te avisaremos cuando los revisemos");
      return queryClient.invalidateQueries({ queryKey: ["permissions"] });
    },
  });

  // Un 400 en attachments nombra la etiqueta del documento: se muestra en su hueco.
  const apiError = send.isError ? toApiError(send.error) : null;
  const attachmentsError = apiError?.fields.attachments;
  const slotError = (label: string) =>
    attachmentsError?.includes(label) ? attachmentsError : undefined;
  const generalError =
    apiError && !definition.requiredAttachments.some((r) => slotError(r.label))
      ? (attachmentsError ?? apiError.message)
      : undefined;

  const complete = definition.requiredAttachments.every((r) => slots[r.key]);

  return (
    <m.form
      {...ENTER}
      onSubmit={(e) => {
        e.preventDefault();
        if (complete) send.mutate();
      }}
      className="grid gap-5"
    >
      <div className="flex gap-4 rounded-2xl bg-highlight-soft p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-background text-highlight-strong">
          <IdCard className="size-5" strokeWidth={1.6} />
        </span>
        <p className="text-[14.5px] text-highlight-foreground">
          Para reservar necesitamos confirmar tu identidad. Un administrador
          revisa tus documentos.{" "}
          <Link
            to="/politicas#reservas"
            className="font-semibold text-foreground underline underline-offset-2"
          >
            Política de reservas
          </Link>
        </p>
      </div>

      {definition.requiredAttachments.map((r) => (
        <DocumentSlot
          key={r.key}
          label={r.label}
          allowedContentTypes={r.allowedContentTypes}
          value={slots[r.key]}
          onChange={(id) => {
            if (send.isError) send.reset();
            setSlots((s) => ({ ...s, [r.key]: id }));
          }}
          error={slotError(r.label)}
        />
      ))}

      {generalError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{generalError}</AlertDescription>
        </Alert>
      )}

      <div>
        <Button
          type="submit"
          size="lg"
          className="rounded-full"
          disabled={!complete || send.isPending}
          aria-busy={send.isPending}
        >
          {send.isPending && <LoaderCircle className="animate-spin" />}
          {send.isPending ? "Enviando…" : "Enviar a revisión"}
        </Button>
        {!complete && (
          <p className="mt-2 text-[13px] text-muted-foreground">
            Elige o sube todos los documentos para enviarlos.
          </p>
        )}
      </div>
    </m.form>
  );
}

function SentFiles({ request }: { request: PermissionRequest }) {
  if (request.attachments.length === 0) return null;
  return (
    <ul className="mt-3 grid gap-1.5">
      {request.attachments.map((a) => (
        <li key={a.key} className="flex items-center gap-2 text-[14px]">
          <FileText className="size-4 shrink-0" strokeWidth={1.8} />
          <span>
            {a.label}: {a.missing ? "eliminado" : (a.fileName ?? "documento")}
          </span>
        </li>
      ))}
    </ul>
  );
}

function StatusCard({
  icon: Icon,
  badge,
  title,
  action,
  children,
}: {
  icon: typeof BadgeCheck;
  badge: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <m.section
      {...ENTER}
      role="status"
      className="rounded-2xl bg-highlight-soft p-6 md:p-8"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-background text-highlight-strong">
          <Icon className="size-6" strokeWidth={1.6} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-2">{badge}</div>
          <h2 className="text-xl leading-tight font-bold tracking-tight">
            {title}
          </h2>
          <div className="mt-2 max-w-130 text-[14.5px] text-highlight-foreground">
            {children}
          </div>
          {action && <div className="mt-5">{action}</div>}
        </div>
      </div>
    </m.section>
  );
}
