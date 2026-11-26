import { useQuery } from "@tanstack/react-query";
import { Copy, Info } from "lucide-react";
import { cn } from "cn";

import { getQueuedEmail } from "@/api/admin.api";
import { SectionError } from "@/components/custom/ErrorStates";
import { Skeleton } from "@/components/custom/Skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/format";
import { EMAIL_STATUS_LABEL, EMAIL_STATUS_VARIANT } from "@/lib/labels";
import { queryKeys } from "@/lib/query-keys";
import { showToast } from "@/stores/session.store";
import type { QueuedEmail } from "@/types/types";

interface EmailSheetProps {
  id: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Detalle de un correo de la cola (?correo=<id>): todos los campos, fechas absolutas y el último
// error completo. El cuerpo no existe en la API, a propósito.
export default function EmailSheet({
  id,
  open,
  onOpenChange,
}: EmailSheetProps) {
  const email = useQuery({
    queryKey: queryKeys.adminEmail(id ?? ""),
    queryFn: () => getQueuedEmail(id!),
    enabled: Boolean(id),
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle className="truncate">
            {email.data?.subject ?? "Correo"}
          </SheetTitle>
          <SheetDescription className="truncate">
            {email.data ? `Para ${email.data.to}` : "Detalle del correo"}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {email.isPending ? (
            <div className="grid gap-3" aria-busy="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-4 rounded-full" />
              ))}
            </div>
          ) : email.isError ? (
            <SectionError error={email.error} onRetry={() => email.refetch()} />
          ) : (
            <Detail email={email.data} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done);
  } catch {
    showToast("No pudimos copiar. Selecciona el texto y cópialo a mano.");
  }
}

function Detail({ email: e }: { email: QueuedEmail }) {
  return (
    <>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-6 gap-y-3.5 text-sm">
        <dt className="text-muted-foreground">Estado</dt>
        <dd>
          <Badge variant={EMAIL_STATUS_VARIANT[e.status]}>
            {EMAIL_STATUS_LABEL[e.status]}
          </Badge>
        </dd>
        <dt className="text-muted-foreground">Para</dt>
        <dd className="font-semibold break-all">{e.to}</dd>
        <dt className="text-muted-foreground">Asunto</dt>
        <dd className="break-words">{e.subject}</dd>
        <dt className="text-muted-foreground">Intentos</dt>
        <dd className="font-semibold tabular-nums">{e.attempts}</dd>
        <dt className="text-muted-foreground">ID</dt>
        <dd className="font-mono text-[12.5px] break-all">{e.id}</dd>
      </dl>

      <h3 className="mt-8 mb-3 text-[13px] font-bold tracking-wide text-muted-foreground uppercase">
        Recorrido
      </h3>
      <Timeline email={e} />

      {e.lastError && (
        <>
          <h3 className="mt-8 mb-2 text-[13px] font-bold tracking-wide text-muted-foreground uppercase">
            Último error
          </h3>
          <pre className="max-h-64 overflow-auto rounded-xl bg-secondary p-3 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap">
            {e.lastError}
          </pre>
        </>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {e.lastError && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => copy(e.lastError!, "Copiamos el error")}
          >
            <Copy /> Copiar error
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => copy(e.id, "Copiamos el ID")}
        >
          <Copy /> Copiar ID
        </Button>
      </div>

      <p className="mt-8 flex gap-2 rounded-xl bg-secondary p-3 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
        El cuerpo del correo no se muestra: puede contener enlaces o códigos de
        un solo uso (activación, recuperación de contraseña).
      </p>
    </>
  );
}

// Creado → Último intento → Enviado o Fallido, con fechas absolutas.
function Timeline({ email: e }: { email: QueuedEmail }) {
  const steps: { label: string; at: string | null; tone?: string }[] = [
    { label: "Creado", at: e.createdAt },
    { label: "Último intento", at: e.lastAttemptAt },
    e.status === "Failed"
      ? { label: "Fallido", at: e.failedAt, tone: "bg-destructive" }
      : {
          label: "Enviado",
          at: e.sentAt,
          tone: "bg-success",
        },
  ];

  return (
    <ol className="grid gap-4">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3">
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute top-4 left-[5px] h-[calc(100%+0.25rem)] w-px bg-border"
            />
          )}
          <span
            aria-hidden="true"
            className={cn(
              "relative mt-1 size-[11px] shrink-0 rounded-full border-2 border-background ring-1 ring-border",
              s.at ? (s.tone ?? "bg-primary") : "bg-secondary",
            )}
          />
          <div className="text-sm">
            <p
              className={cn("font-semibold", !s.at && "text-muted-foreground")}
            >
              {s.label}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {s.at ? formatDateTime(s.at) : "Todavía no"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
