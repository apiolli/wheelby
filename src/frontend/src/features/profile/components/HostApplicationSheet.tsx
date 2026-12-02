import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  LoaderCircle,
} from "lucide-react";
import { Link } from "react-router";
import { cn } from "cn";

import { toApiError } from "@/api/errors";
import { requestPermission } from "@/api/wheelby.api";
import DisabledHint from "@/components/custom/DisabledHint";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsVerified, usePermissionDefinition } from "@/hooks/usePermissions";
import { PUBLISH_VEHICLE } from "@/lib/permissions";
import { showToast } from "@/stores/session.store";
import { HOST_TERMS, HOST_TERMS_VERSION } from "../host-terms";
import DocumentSlot from "./DocumentSlot";

// RF-ANF-01: solicitud de anfitrión con sus requisitos (cuenta verificada, matrícula y términos).
// Los documentos que se piden y la versión de los términos salen del catálogo.
export default function HostApplicationSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Solicitud de anfitrión</SheetTitle>
          <SheetDescription>
            Para publicar vehículos cumple los tres requisitos. Un administrador
            revisa tu solicitud.
          </SheetDescription>
        </SheetHeader>
        {/* Se monta al abrir: cada apertura empieza con el formulario limpio. */}
        {open && <HostApplicationForm onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

function HostApplicationForm({ onDone }: { onDone: () => void }) {
  const termsId = useId();
  const queryClient = useQueryClient();
  const { verified } = useIsVerified();
  const { definition, ...catalog } = usePermissionDefinition(PUBLISH_VEHICLE);
  const [slots, setSlots] = useState<Record<string, string | null>>({});
  const [accepted, setAccepted] = useState(false);

  const send = useMutation({
    mutationFn: () =>
      requestPermission(
        PUBLISH_VEHICLE,
        Object.entries(slots)
          .filter(([, id]) => id)
          .map(([key, documentId]) => ({ key, documentId: documentId! })),
        accepted,
      ),
    onSuccess: () => {
      showToast("Enviamos tu solicitud. Te avisaremos cuando la revisemos");
      onDone();
      return queryClient.invalidateQueries({ queryKey: ["permissions"] });
    },
  });

  if (catalog.isPending)
    return <div className="m-5 h-40 animate-pulse rounded-2xl bg-secondary" />;
  if (!definition)
    return (
      <Alert variant="destructive" className="m-5 w-auto">
        <CircleAlert />
        <AlertDescription>
          La solicitud de anfitrión no está disponible ahora.
        </AlertDescription>
      </Alert>
    );

  const termsChanged = definition.termsVersion !== HOST_TERMS_VERSION;
  const required = definition.requiredAttachments;
  const documentsReady = required.every((r) => slots[r.key]);
  const apiError = send.isError ? toApiError(send.error) : null;
  const termsError = apiError?.fields.acceptterms;
  const attachmentsError = apiError?.fields.attachments;
  const generalError =
    apiError && !termsError && !attachmentsError ? apiError.message : undefined;

  const requirements = [
    { label: "Cuenta verificada", done: verified === true },
    { label: "Matrícula del vehículo", done: documentsReady },
    { label: "Aceptar los términos", done: accepted },
  ];
  const canSend =
    verified === true && documentsReady && accepted && !termsChanged;

  const submitButton = (
    <Button
      type="submit"
      size="lg"
      className="rounded-full"
      disabled={!canSend || send.isPending}
      aria-busy={send.isPending}
    >
      {send.isPending && <LoaderCircle className="animate-spin" />}
      {send.isPending ? "Enviando…" : "Enviar solicitud"}
    </Button>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) send.mutate();
      }}
      className="grid gap-6 px-5 pb-6"
    >
      <section aria-labelledby="host-reqs">
        <h3 id="host-reqs" className="mb-2 text-[15px] font-bold">
          Requisitos
        </h3>
        <ul className="grid gap-2">
          {requirements.map((r) => (
            <li key={r.label} className="flex items-center gap-2.5 text-[14px]">
              {r.done ? (
                <CircleCheck
                  className="size-4.5 text-success"
                  aria-hidden="true"
                />
              ) : (
                <CircleDashed
                  className="size-4.5 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span className="flex-1">{r.label}</span>
              <span
                className={cn(
                  "text-[12.5px] font-semibold",
                  r.done ? "text-success" : "text-muted-foreground",
                )}
              >
                {r.done ? "Cumplido" : "Falta"}
              </span>
            </li>
          ))}
        </ul>
        {verified !== true && (
          <p className="mt-3 text-[13.5px]">
            <Link
              to="/perfil/verificacion?volver=/perfil/anfitrion"
              className="font-semibold underline underline-offset-2"
            >
              Verifica tu cuenta primero
            </Link>
          </p>
        )}
      </section>

      {required.map((r) => (
        <DocumentSlot
          key={r.key}
          label={r.label}
          allowedContentTypes={r.allowedContentTypes}
          value={slots[r.key] ?? null}
          onChange={(id) => {
            if (send.isError) send.reset();
            setSlots((s) => ({ ...s, [r.key]: id }));
          }}
          error={
            attachmentsError?.includes(r.label) ? attachmentsError : undefined
          }
        />
      ))}
      {attachmentsError &&
        !required.some((r) => attachmentsError.includes(r.label)) && (
          <p className="-mt-3 text-[12.5px] text-destructive">
            {attachmentsError}
          </p>
        )}

      <section aria-labelledby={`${termsId}-title`} className="grid gap-3">
        <h3 id={`${termsId}-title`} className="text-[15px] font-bold">
          Términos de anfitrión{" "}
          <span className="font-normal text-muted-foreground">
            · versión {HOST_TERMS_VERSION}
          </span>
        </h3>
        <ol
          tabIndex={0}
          aria-label="Términos de anfitrión"
          className="max-h-48 list-decimal overflow-y-auto rounded-xl border border-border py-3 pr-3 pl-8 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {HOST_TERMS.map((t) => (
            <li key={t} className="py-1">
              {t}
            </li>
          ))}
        </ol>
        <Link
          to="/politicas#anfitriones"
          className="text-[13px] font-semibold underline underline-offset-2"
        >
          Política de anfitriones
        </Link>
        {termsChanged ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>
              Los términos cambiaron; recarga la página.
            </AlertDescription>
          </Alert>
        ) : (
          <label className="flex items-start gap-2.5 text-[14px]">
            <Checkbox
              checked={accepted}
              onCheckedChange={(v) => {
                if (send.isError) send.reset();
                setAccepted(v === true);
              }}
              aria-invalid={Boolean(termsError) || undefined}
              aria-describedby={termsError ? `${termsId}-error` : undefined}
              className="mt-0.5"
            />
            <span>
              Leí y acepto los términos de anfitrión (versión{" "}
              {HOST_TERMS_VERSION})
            </span>
          </label>
        )}
        {termsError && (
          <p id={`${termsId}-error`} className="text-[12.5px] text-destructive">
            {termsError}
          </p>
        )}
      </section>

      {generalError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{generalError}</AlertDescription>
        </Alert>
      )}

      <div>
        {verified !== true ? (
          <DisabledHint hint="Primero verifica tu cuenta">
            {submitButton}
          </DisabledHint>
        ) : (
          submitButton
        )}
      </div>
    </form>
  );
}
