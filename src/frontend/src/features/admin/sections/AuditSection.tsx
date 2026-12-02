import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { m } from "motion/react";
import { ChevronRight, Lock, RefreshCw, ScrollText } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { cn } from "cn";
import { toast } from "sonner";

import { useEffect, useState } from "react";

import { listAuditEntries } from "@/api/admin.api";
import { toApiError } from "@/api/errors";
import { SectionError } from "@/components/custom/ErrorStates";
import Pagination from "@/components/custom/Pagination";
import { FadeIn, TableSkeleton } from "@/components/custom/Skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useNow } from "@/hooks/useNow";
import {
  actionMeta,
  AUDIT_FILTER_PARAMS,
  documentName,
  ENTITY_SHORT_LABEL,
  entityName,
  shortRef,
  isSystemActor,
  formatAgo,
  summarize,
  type UserLookup,
} from "@/lib/audit";
import { STAGGER_ITEM, STAGGER_LIST } from "@/lib/motion";
import { queryKeys } from "@/lib/query-keys";
import { parseAuditParams } from "@/lib/schemas";
import type { AuditEntry, AuditFilters, AuditPage } from "@/types/types";
import AdminHeading from "../components/AdminHeading";
import {
  AuditActionIcon,
  AuditActor,
  AuditEntity,
  AuditWhen,
} from "../components/AuditParts";
import AuditSheet from "../components/AuditSheet";
import AuditFilterBar, {
  type AuditFieldErrors,
} from "../components/AuditFilterBar";
import { useAllUsers, useUserLookup } from "../hooks/useAllUsers";

const PAGE_SIZE = 20;

// RF-AUD-07: historial de auditoría del Core, solo lectura. Filtros, página y registro abierto
// viven en la URL (?usuario=&tipo=&entidad=&accion=&desde=&hasta=&pagina=&registro=). No hay
// sondeo: se refresca con "Actualizar" o al volver a la pestaña.
export default function AuditSection() {
  const [params, setParams] = useSearchParams();
  const { filters, page, invalid, entryId } = parseAuditParams(params);
  // Se conserva al cerrar para que el panel no se vacíe durante su animación de salida.
  const [lastEntryId, setLastEntryId] = useState(entryId);
  if (entryId && entryId !== lastEntryId) setLastEntryId(entryId);
  const sheetId = entryId ?? lastEntryId;
  const users = useAllUsers();
  const lookup = useUserLookup();
  const now = useNow(30_000);

  const audit = useQuery({
    queryKey: queryKeys.adminAudit(filters, page),
    queryFn: () => listAuditEntries(filters, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    // Un 400 no mejora reintentando: se muestra junto a su filtro.
    retry: false,
  });

  // Un valor inválido de la URL se descarta (no llega a la API) y se avisa.
  const invalidKeys = invalid.map((i) => i.key).join(",");
  const invalidLabels = invalid.map((i) => i.label).join(", ");
  useEffect(() => {
    if (!invalidKeys) return;
    // Con id: un solo aviso aunque el efecto se repita.
    toast(
      `Quitamos ${invalidLabels} del filtro: el valor de la dirección no es válido.`,
      { id: "audit-invalid-params", duration: 2400 },
    );
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of invalidKeys.split(",")) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [invalidKeys, invalidLabels, setParams]);

  // Un 400 deja a la vista la última tabla buena, con el error junto al filtro que lo causó.
  const apiError = audit.isError ? toApiError(audit.error) : null;
  const badRequest = apiError?.status === 400;
  const [lastGood, setLastGood] = useState<AuditPage | undefined>(undefined);
  if (audit.data && !audit.isPlaceholderData && audit.data !== lastGood)
    setLastGood(audit.data);
  const data = audit.data ?? (badRequest ? lastGood : undefined);
  const fieldErrors: AuditFieldErrors = badRequest ? apiError!.fields : {};

  // Chip de la entidad: el nombre resuelto o una referencia corta.
  const entityChip = filters.entityId
    ? entityChipLabel(filters, data?.items, lookup)
    : undefined;

  const filtered = AUDIT_FILTER_PARAMS.some((key) => params.has(key));
  const clearFilters = () => {
    const next = new URLSearchParams(params);
    for (const key of [...AUDIT_FILTER_PARAMS, "pagina"]) next.delete(key);
    setParams(next);
  };

  // Enlace a un registro conservando filtros y página.
  const hrefFor = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("registro", id);
    return `?${next}`;
  };

  const items = data?.items ?? [];

  return (
    <>
      <AdminHeading
        title="Auditoría"
        description="Quién hizo qué, sobre qué y cuándo."
      >
        <div className="flex items-center gap-2">
          {audit.dataUpdatedAt > 0 && (
            <span
              className="text-[13px] text-muted-foreground"
              aria-live="polite"
            >
              Actualizado{" "}
              {formatAgo(
                audit.dataUpdatedAt,
                Math.max(now, audit.dataUpdatedAt),
              )}
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={() => audit.refetch()}
            disabled={audit.isFetching}
            aria-busy={audit.isFetching}
          >
            <RefreshCw className={cn(audit.isFetching && "animate-spin")} />
            Actualizar
          </Button>
        </div>
      </AdminHeading>

      <div className="-mt-3 mb-5 flex flex-wrap items-center gap-3">
        <Badge variant="muted">
          <Lock /> Solo lectura
        </Badge>
        {data && (
          <span className="text-[13px] text-muted-foreground">
            {data.totalItems} {data.totalItems === 1 ? "registro" : "registros"}
          </span>
        )}
      </div>

      <AuditFilterBar
        filters={filters}
        users={users.data}
        entityChip={entityChip}
        errors={fieldErrors}
      />

      {audit.isError && !data ? (
        <SectionError
          error={audit.error}
          onRetry={() => audit.refetch()}
          className="bg-background"
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-soft bg-background">
          {!data ? (
            <TableSkeleton rows={6} columns={5} />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <ScrollText
                className="size-6 text-muted-foreground"
                strokeWidth={1.6}
              />
              <p className="mt-3 text-[14px] text-muted-foreground">
                {filtered
                  ? "No hay registros con estos filtros."
                  : "Aún no hay actividad registrada."}
              </p>
              {filtered && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 rounded-full"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : (
            <FadeIn
              className={cn(
                "transition-opacity",
                audit.isPlaceholderData && "opacity-60",
              )}
            >
              <AuditTable
                key={`${page}-${JSON.stringify(filters)}`}
                items={items}
                now={audit.dataUpdatedAt}
                lookup={lookup}
                hrefFor={hrefFor}
                selectedId={params.get("registro")}
              />
              <AuditCards
                items={items}
                now={audit.dataUpdatedAt}
                lookup={lookup}
                hrefFor={hrefFor}
              />
            </FadeIn>
          )}
        </div>
      )}
      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          className="mt-6"
        />
      )}

      <AuditSheet
        id={sheetId}
        open={Boolean(entryId)}
        onOpenChange={(open) => {
          if (open) return;
          const next = new URLSearchParams(params);
          next.delete("registro");
          setParams(next);
        }}
        cached={data?.items.find((e) => e.id === sheetId)}
        lookup={lookup}
      />
    </>
  );
}

// "Usuario: Ana Pérez", "Documento: contrato.pdf" o, si no se puede resolver, "Solicitud · 3f2a…".
function entityChipLabel(
  filters: AuditFilters,
  items: AuditEntry[] | undefined,
  lookup: UserLookup,
) {
  const id = filters.entityId!;
  const type = filters.entityType;
  const name =
    type === "User"
      ? lookup(id)?.fullName
      : type === "Document"
        ? documentName(items, id)
        : undefined;
  const label = type ? ENTITY_SHORT_LABEL[type] : "Entidad";
  return name ? `${label}: ${name}` : `${label} · ${shortRef(id)}`;
}

interface ListProps {
  items: AuditEntry[];
  now: number;
  lookup: UserLookup;
  hrefFor: (id: string) => string;
}

// Pantallas anchas (xl): una fila por registro. El enlace principal es la acción y su área (::after) cubre
// toda la fila; los Tooltips quedan por encima (z-10). Nunca un botón dentro de un enlace.
function AuditTable({
  items,
  now,
  lookup,
  hrefFor,
  selectedId,
}: ListProps & { selectedId: string | null }) {
  return (
    <div className="hidden xl:block">
      <Table>
        <TableHeader className="bg-secondary/60">
          <TableRow>
            <TableHead>Cuándo</TableHead>
            <TableHead>Quién</TableHead>
            <TableHead>Acción</TableHead>
            <TableHead>Entidad</TableHead>
            <TableHead>Cambio</TableHead>
          </TableRow>
        </TableHeader>
        <m.tbody {...STAGGER_LIST} className="[&_tr:last-child]:border-0">
          {items.map((entry) => (
            <m.tr
              key={entry.id}
              {...STAGGER_ITEM}
              data-state={selectedId === entry.id ? "selected" : undefined}
              className="relative border-b border-border-soft transition-colors hover:bg-secondary/60 has-[a:focus-visible]:bg-secondary/60 data-[state=selected]:bg-secondary"
            >
              <td className="px-4 py-3 align-middle text-[13px] text-muted-foreground">
                <AuditWhen occurredAt={entry.occurredAt} now={now} />
              </td>
              <td className="px-4 py-3 align-middle">
                <AuditActor entry={entry} />
              </td>
              <td className="px-4 py-3 align-middle">
                <span className="flex items-center gap-2.5">
                  <AuditActionIcon action={entry.action} />
                  <Link
                    to={hrefFor(entry.id)}
                    className="text-[13.5px] font-semibold whitespace-nowrap outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                  >
                    {actionMeta(entry.action).label}
                  </Link>
                </span>
              </td>
              <td className="px-4 py-3 align-middle">
                <AuditEntity entry={entry} name={entityName(entry, lookup)} />
              </td>
              <td className="max-w-72 px-4 py-3 align-middle text-[13.5px]">
                <span className="line-clamp-2">{summarize(entry) || "—"}</span>
              </td>
            </m.tr>
          ))}
        </m.tbody>
      </Table>
    </div>
  );
}

// Móvil y pantallas medianas: tarjetas con el mismo contenido; la tarjeta entera es el enlace.
function AuditCards({ items, now, lookup, hrefFor }: ListProps) {
  return (
    <m.ul {...STAGGER_LIST} className="divide-y divide-border-soft xl:hidden">
      {items.map((entry) => {
        const name = entityName(entry, lookup);
        const change = summarize(entry);
        return (
          <m.li key={entry.id} {...STAGGER_ITEM} className="relative">
            <div className="flex gap-3 px-4 py-3.5">
              <AuditActionIcon action={entry.action} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <Link
                    to={hrefFor(entry.id)}
                    className="text-[14px] font-semibold outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                  >
                    {actionMeta(entry.action).label}
                  </Link>
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    <AuditWhen occurredAt={entry.occurredAt} now={now} />
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                  {isSystemActor(entry) ? "Sistema" : entry.actorEmail} ·{" "}
                  {name ?? `#${entry.entityId.slice(0, 8)}`}
                </p>
                {change && (
                  <p className="mt-1 line-clamp-2 text-[13px]">{change}</p>
                )}
              </div>
              <ChevronRight
                className="size-4 shrink-0 self-center text-muted-foreground"
                strokeWidth={2}
                aria-hidden="true"
              />
            </div>
          </m.li>
        );
      })}
    </m.ul>
  );
}
