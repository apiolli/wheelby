import type { ReactNode } from "react";
import { Cpu } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ACTOR_ROLE_LABEL,
  actionMeta,
  actorRoleVariant,
  AUDIT_TONE_CLASS,
  entityLabel,
  formatUtc,
  formatWhen,
  isSystemActor,
} from "@/lib/audit";
import { initial } from "@/lib/format";
import type { AuditEntry } from "@/types/types";

// Piezas de la auditoría que comparten la tabla, las tarjetas y el detalle.

// Texto con un detalle en un Tooltip, alcanzable con el teclado. relative z-10: queda por encima
// del área del enlace principal de la fila.
export function WithTooltip({
  children,
  tip,
  className,
}: {
  children: ReactNode;
  tip: string | undefined;
  className?: string;
}) {
  if (!tip) return <span className={className}>{children}</span>;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className={cn(
              "relative z-10 rounded underline decoration-dotted decoration-muted-foreground/50 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              className,
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-90 break-all">{tip}</TooltipContent>
    </Tooltip>
  );
}

// Cuándo: hora local, con la hora UTC en el Tooltip.
export function AuditWhen({
  occurredAt,
  now,
}: {
  occurredAt: string;
  now: number;
}) {
  return (
    <WithTooltip tip={formatUtc(occurredAt)} className="whitespace-nowrap">
      <time dateTime={occurredAt}>{formatWhen(occurredAt, now)}</time>
    </WithTooltip>
  );
}

// Círculo de 32 px con el ícono de la acción sobre el fondo suave de su tono.
export function AuditActionIcon({
  action,
  className,
}: {
  action: string;
  className?: string;
}) {
  const meta = actionMeta(action);
  const Icon = meta.icon;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full",
        AUDIT_TONE_CLASS[meta.tone],
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={1.9} />
    </span>
  );
}

export function ActorRoleBadge({ role }: { role: string }) {
  return (
    <Badge variant={actorRoleVariant(role)}>
      {ACTOR_ROLE_LABEL[role] ?? role}
    </Badge>
  );
}

// Quién: avatar de iniciales, correo e insignia de rol. El sistema lleva Cpu y "Sistema".
export function AuditActor({ entry }: { entry: AuditEntry }) {
  const system = isSystemActor(entry);
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold",
          system
            ? "bg-secondary text-muted-foreground"
            : "bg-primary-soft text-primary",
        )}
      >
        {system ? (
          <Cpu className="size-4" strokeWidth={1.9} />
        ) : (
          initial(entry.actorEmail)
        )}
      </span>
      <span className="min-w-0">
        <span className="block max-w-56 truncate text-[13.5px] font-semibold">
          {system ? "Sistema" : entry.actorEmail}
        </span>
        {!system && (
          <span className="mt-0.5 block">
            <ActorRoleBadge role={entry.actorRole} />
          </span>
        )}
      </span>
    </span>
  );
}

// Entidad: tipo y nombre resuelto, con el id corto en texto secundario.
export function AuditEntity({
  entry,
  name,
}: {
  entry: AuditEntry;
  name: string | undefined;
}) {
  return (
    <span className="block min-w-0">
      <span className="block text-[12.5px] text-muted-foreground">
        {entityLabel(entry.entityType)}
      </span>
      <span className="block max-w-56 truncate text-[13.5px] font-semibold">
        {name ?? `#${entry.entityId.slice(0, 8)}`}
      </span>
      {name && (
        <span className="block font-mono text-[11.5px] text-muted-foreground">
          #{entry.entityId.slice(0, 8)}
        </span>
      )}
    </span>
  );
}
