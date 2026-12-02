import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Braces,
  ChevronDown,
  Copy,
  Cpu,
  Info,
  SearchX,
  Table2,
} from "lucide-react";
import { Link } from "react-router";
import { cn } from "cn";

import { getAuditEntry } from "@/api/admin.api";
import { toApiError } from "@/api/errors";
import { SectionError } from "@/components/custom/ErrorStates";
import { Skeleton } from "@/components/custom/Skeletons";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  actionMeta,
  entityLabel,
  entityName,
  fieldLabel,
  formatAuditValue,
  formatUtc,
  isSystemActor,
  type UserLookup,
} from "@/lib/audit";
import { formatDateTime } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { auditTypeSlug } from "@/lib/schemas";
import { showToast } from "@/stores/session.store";
import type { AuditEntry } from "@/types/types";
import { ActorRoleBadge, AuditActionIcon, WithTooltip } from "./AuditParts";

interface AuditSheetProps {
  id: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // El registro tal como vino en la lista, si está: evita otra petición.
  cached: AuditEntry | undefined;
  lookup: UserLookup;
}

// RF-AUD-01: detalle de un registro (?registro=<id>). Toma el de la lista si está; si se abrió
// por un enlace directo, lo pide con GET /admin/audit/{id}. Un 404 (sin code propio: se decide
// por el estado HTTP) dice que no existe.
export default function AuditSheet({
  id,
  open,
  onOpenChange,
  cached,
  lookup,
}: AuditSheetProps) {
  const query = useQuery({
    queryKey: queryKeys.adminAuditEntry(id ?? ""),
    queryFn: () => getAuditEntry(id!),
    enabled: Boolean(id) && !cached,
    retry: false,
  });
  const entry = cached ?? query.data;
  const notFound = query.isError && toApiError(query.error).status === 404;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {entry ? (
          <Detail key={entry.id} entry={entry} lookup={lookup} />
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Registro de auditoría</SheetTitle>
              <SheetDescription className="sr-only">
                Detalle del registro
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {notFound ? (
                <div className="flex flex-col items-center py-10 text-center">
                  <SearchX
                    className="size-6 text-muted-foreground"
                    strokeWidth={1.6}
                  />
                  <p className="mt-3 font-semibold">Este registro no existe.</p>
                  <p className="mt-1 text-[13.5px] text-muted-foreground">
                    Revisa el enlace o vuelve al historial.
                  </p>
                </div>
              ) : query.isError ? (
                <SectionError
                  error={query.error}
                  onRetry={() => query.refetch()}
                />
              ) : (
                <div className="grid gap-3" aria-busy="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-4 rounded-full" />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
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

const sectionTitle =
  "mb-3 text-[13px] font-bold tracking-wide text-muted-foreground uppercase";
const linkClass =
  "rounded text-[13px] font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

function Detail({ entry, lookup }: { entry: AuditEntry; lookup: UserLookup }) {
  const [json, setJson] = useState(false);
  const meta = actionMeta(entry.action);
  const system = isSystemActor(entry);
  const name = entityName(entry, lookup);
  const typeSlug = auditTypeSlug(entry.entityType);
  const entityHistory = `/admin/auditoria?${new URLSearchParams(
    typeSlug
      ? { tipo: typeSlug, entidad: entry.entityId }
      : { entidad: entry.entityId },
  )}`;

  return (
    <>
      <SheetHeader className="flex items-start gap-3">
        <AuditActionIcon action={entry.action} className="mt-0.5 size-10" />
        <div className="min-w-0">
          <SheetTitle>{meta.label}</SheetTitle>
          <SheetDescription>
            <time dateTime={entry.occurredAt}>
              {formatDateTime(entry.occurredAt)}
            </time>
            <span className="block text-[12.5px]">
              {formatUtc(entry.occurredAt)}
            </span>
          </SheetDescription>
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <section aria-labelledby="audit-who">
          <h3 id="audit-who" className={sectionTitle}>
            Quién
          </h3>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-6 gap-y-2.5 text-sm">
            <dt className="text-muted-foreground">Correo</dt>
            <dd className="font-semibold break-all">
              {system ? (
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="size-4" strokeWidth={1.9} /> Sistema
                </span>
              ) : (
                entry.actorEmail
              )}
            </dd>
            <dt className="text-muted-foreground">Rol</dt>
            <dd>
              <ActorRoleBadge role={entry.actorRole} />
            </dd>
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono text-[12px] break-all">{entry.actorId}</dd>
          </dl>
          <Link
            to={`/admin/auditoria?usuario=${entry.actorId}`}
            className={cn(linkClass, "mt-3 inline-block")}
          >
            Ver sus acciones
          </Link>
        </section>

        <section aria-labelledby="audit-what" className="mt-7">
          <h3 id="audit-what" className={sectionTitle}>
            Sobre qué
          </h3>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-6 gap-y-2.5 text-sm">
            <dt className="text-muted-foreground">Tipo</dt>
            <dd>{entityLabel(entry.entityType)}</dd>
            {name && (
              <>
                <dt className="text-muted-foreground">Nombre</dt>
                <dd className="font-semibold break-words">{name}</dd>
              </>
            )}
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono text-[12px] break-all">
              {entry.entityId}
            </dd>
          </dl>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <Link to={entityHistory} className={linkClass}>
              Ver historial de esta entidad
            </Link>
            {entry.entityType === "User" && (
              <Link
                to={`/admin/usuarios?cuenta=${entry.entityId}`}
                className={linkClass}
              >
                Abrir cuenta
              </Link>
            )}
            {entry.entityType === "Document" && (
              <Link to="/admin/documentos" className={linkClass}>
                Ir a Documentos
              </Link>
            )}
          </div>
        </section>

        <section aria-labelledby="audit-diff" className="mt-7">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 id="audit-diff" className={cn(sectionTitle, "mb-0")}>
              Antes y después
            </h3>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              aria-pressed={json}
              onClick={() => setJson((v) => !v)}
            >
              {json ? <Table2 /> : <Braces />}
              {json ? "Ver tabla" : "Ver JSON"}
            </Button>
          </div>
          {json ? (
            <div className="grid gap-3">
              <JsonBlock title="Antes" value={entry.oldValues} />
              <JsonBlock title="Después" value={entry.newValues} />
            </div>
          ) : (
            <DiffTable entry={entry} lookup={lookup} />
          )}
        </section>

        <div className="mt-7 flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => copy(entry.id, "Copiamos el ID del registro")}
          >
            <Copy /> Copiar ID del registro
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => copy(entry.entityId, "Copiamos el ID de la entidad")}
          >
            <Copy /> Copiar ID de la entidad
          </Button>
        </div>

        <p className="mt-7 flex gap-2 rounded-xl bg-secondary p-3 text-[13px] text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
          Este registro no se puede editar ni borrar. Nunca guarda contraseñas,
          códigos ni tokens.
        </p>
      </div>
    </>
  );
}

function JsonBlock({
  title,
  value,
}: {
  title: string;
  value: Record<string, unknown>;
}) {
  return (
    <div>
      <p className="mb-1 text-[12.5px] font-semibold text-muted-foreground">
        {title}
      </p>
      <pre className="max-h-64 overflow-auto rounded-xl bg-secondary p-3 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

const isAbsent = (values: Record<string, unknown>) =>
  values.state === "absent" && Object.keys(values).length === 1;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// Campo | Antes | Después, con la unión de las claves: primero las que cambiaron y después las
// iguales, plegadas en "N campos sin cambios". El cambio no se marca solo con color: el valor
// anterior va tachado y una flecha con texto ("cambió a") separa los dos.
function DiffTable({
  entry,
  lookup,
}: {
  entry: AuditEntry;
  lookup: UserLookup;
}) {
  const [showSame, setShowSame] = useState(false);
  const before = entry.oldValues ?? {};
  const after = entry.newValues ?? {};
  const absentBefore = isAbsent(before);
  const absentAfter = isAbsent(after);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changed = keys.filter((k) => !same(before[k], after[k]));
  const unchanged = keys.filter((k) => same(before[k], after[k]));

  const cell = (
    values: Record<string, unknown>,
    key: string,
    absent: boolean,
  ) => {
    if (absent) return { text: "No existía" };
    if (!Object.hasOwn(values, key)) return { text: "—" };
    return formatAuditValue(key, values[key], lookup);
  };

  const row = (key: string, isChanged: boolean) => {
    const a = cell(before, key, absentBefore);
    const b = cell(after, key, absentAfter);
    return (
      <tr key={key} className="border-b border-border-soft last:border-0">
        <th
          scope="row"
          className="py-2.5 pr-3 text-left align-top text-[12.5px] font-semibold text-muted-foreground"
        >
          {fieldLabel(key)}
        </th>
        <td
          className={cn(
            "px-2 py-2.5 align-top break-words",
            isChanged && "bg-destructive-soft line-through decoration-1",
          )}
        >
          <WithTooltip tip={a.tooltip}>{a.text}</WithTooltip>
        </td>
        <td
          className={cn(
            "px-2 py-2.5 align-top break-words",
            isChanged && "bg-success-soft",
          )}
        >
          {isChanged && (
            <ArrowRight
              role="img"
              aria-label="cambió a"
              className="mr-1 inline size-3.5 align-[-2px] text-success"
              strokeWidth={2.2}
            />
          )}
          <WithTooltip tip={b.tooltip}>{b.text}</WithTooltip>
        </td>
      </tr>
    );
  };

  return (
    <table className="w-full table-fixed text-[13px]">
      <colgroup>
        <col className="w-[34%]" />
        <col className="w-[33%]" />
        <col className="w-[33%]" />
      </colgroup>
      <thead>
        <tr className="border-b border-border-soft text-[12px] text-muted-foreground">
          <th scope="col" className="py-2 pr-3 text-left font-semibold">
            Campo
          </th>
          <th scope="col" className="px-2 py-2 text-left font-semibold">
            Antes
          </th>
          <th scope="col" className="px-2 py-2 text-left font-semibold">
            Después
          </th>
        </tr>
      </thead>
      <tbody>{changed.map((k) => row(k, true))}</tbody>
      {unchanged.length > 0 && (
        <tbody>
          <tr>
            <td colSpan={3} className="pt-3">
              <button
                type="button"
                aria-expanded={showSame}
                onClick={() => setShowSame((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded text-[13px] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform",
                    showSame && "rotate-180",
                  )}
                  strokeWidth={2}
                />
                {unchanged.length}{" "}
                {unchanged.length === 1
                  ? "campo sin cambios"
                  : "campos sin cambios"}
              </button>
            </td>
          </tr>
          {showSame && unchanged.map((k) => row(k, false))}
        </tbody>
      )}
    </table>
  );
}
