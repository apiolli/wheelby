import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { m } from "motion/react";
import {
  ChevronRight,
  MailCheck,
  MailWarning,
  MailX,
  Inbox,
  type LucideIcon,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { cn } from "cn";

import { listQueuedEmails } from "@/api/admin.api";
import { SectionError } from "@/components/custom/ErrorStates";
import Pagination from "@/components/custom/Pagination";
import { FadeIn, TableSkeleton } from "@/components/custom/Skeletons";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatDateTime } from "@/lib/format";
import { EMAIL_STATUS_LABEL, EMAIL_STATUS_VARIANT } from "@/lib/labels";
import { STAGGER_ITEM, STAGGER_LIST } from "@/lib/motion";
import { queryKeys } from "@/lib/query-keys";
import { pageParam } from "@/lib/schemas";
import type { EmailStatus, QueuedEmail } from "@/types/types";
import AdminHeading from "../components/AdminHeading";
import CountUp from "../components/CountUp";
import EmailSheet from "../components/EmailSheet";
import FilterSelect from "../components/FilterSelect";
import { EMAIL_FILTERS, findFilter } from "../filters";

const PAGE_SIZE = 20;

const SUMMARY: {
  status: EmailStatus;
  slug: string;
  label: string;
  icon: LucideIcon;
  tone: string;
}[] = [
  {
    status: "Pending",
    slug: "pendiente",
    label: "Pendientes",
    icon: MailWarning,
    tone: "bg-highlight-soft text-highlight-strong",
  },
  {
    status: "Sent",
    slug: "enviado",
    label: "Enviados",
    icon: MailCheck,
    tone: "bg-success-soft text-success",
  },
  {
    status: "Failed",
    slug: "fallido",
    label: "Fallidos",
    icon: MailX,
    tone: "bg-destructive-soft text-destructive",
  },
];

// RF-NOT-11: la cola de correos, solo de consulta (la API no tiene "reintentar"). Filtro,
// página y correo abierto en la URL (?estado=fallido&pagina=2&correo=<id>). Nunca se muestra el
// cuerpo: los correos de cuenta llevan enlaces de un solo uso.
export default function EmailsSection() {
  const [params, setParams] = useSearchParams();
  const filter = findFilter(EMAIL_FILTERS, params.get("estado"));
  const page = pageParam(params);
  const selectedId = params.get("correo");
  // Se conserva al cerrar para que el panel no se vacíe durante su animación de salida.
  const [lastSelected, setLastSelected] = useState(selectedId);
  if (selectedId && selectedId !== lastSelected) setLastSelected(selectedId);

  const emails = useQuery({
    queryKey: queryKeys.adminEmails(filter.value, page),
    queryFn: () => listQueuedEmails(filter.value, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  const setFilter = (slug: string) => {
    const next = new URLSearchParams(params);
    if (slug === "todos" || slug === filter.slug) next.delete("estado");
    else next.set("estado", slug);
    next.delete("pagina");
    setParams(next, { replace: true });
  };

  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("correo", id);
    else next.delete("correo");
    setParams(next);
  };

  const items = emails.data?.items ?? [];

  return (
    <>
      <AdminHeading
        title="Correos"
        description="La cola de envío: qué salió, qué espera y qué falló tras sus intentos."
      >
        <div className="flex items-center gap-3">
          {emails.data && (
            <span
              className="text-[13px] text-muted-foreground"
              aria-live="polite"
            >
              {emails.data.totalItems}{" "}
              {emails.data.totalItems === 1 ? "correo" : "correos"}
            </span>
          )}
          <FilterSelect
            label="Filtrar por estado"
            value={filter.slug}
            options={EMAIL_FILTERS}
            onChange={setFilter}
          />
        </div>
      </AdminHeading>

      <m.ul
        {...STAGGER_LIST}
        className="mb-6 hidden gap-4 sm:grid sm:grid-cols-3"
        aria-label="Resumen por estado"
      >
        {SUMMARY.map((s) => (
          <SummaryCard
            key={s.status}
            {...s}
            active={filter.value === s.status}
            onSelect={() => setFilter(s.slug)}
          />
        ))}
      </m.ul>

      {emails.isError ? (
        <SectionError
          error={emails.error}
          onRetry={() => emails.refetch()}
          className="bg-background"
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-soft bg-background">
          {emails.isPending ? (
            <TableSkeleton rows={6} columns={6} />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <Inbox
                className="size-6 text-muted-foreground"
                strokeWidth={1.6}
              />
              <p className="mt-3 text-[14px] text-muted-foreground">
                {filter.value === undefined
                  ? "La cola está vacía."
                  : "No hay correos con ese estado."}
              </p>
            </div>
          ) : (
            <FadeIn
              className={cn(
                "transition-opacity",
                emails.isPlaceholderData && "opacity-60",
              )}
            >
              <EmailsTable
                items={items}
                selectedId={selectedId}
                onOpen={open}
              />
              <EmailCards items={items} onOpen={open} />
            </FadeIn>
          )}
        </div>
      )}
      {emails.data && (
        <Pagination
          page={emails.data.page}
          totalPages={emails.data.totalPages}
          className="mt-6"
        />
      )}

      <EmailSheet
        id={selectedId ?? lastSelected}
        open={Boolean(selectedId)}
        onOpenChange={(next) => !next && open(null)}
      />
    </>
  );
}

// Tarjeta-resumen con el total de su estado; al pulsarla filtra (y otra vez, quita el filtro).
function SummaryCard({
  status,
  label,
  icon: Icon,
  tone,
  active,
  onSelect,
}: (typeof SUMMARY)[number] & { active: boolean; onSelect: () => void }) {
  const count = useQuery({
    queryKey: queryKeys.adminEmailsCount(status),
    queryFn: () => listQueuedEmails(status, 1, 1),
  });
  return (
    <m.li {...STAGGER_ITEM}>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className={cn(
          "flex w-full items-center gap-4 rounded-2xl border bg-background p-4 text-left transition-shadow outline-none hover:shadow-float focus-visible:ring-2 focus-visible:ring-ring",
          active ? "border-foreground" : "border-border-soft",
        )}
      >
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            tone,
          )}
        >
          <Icon className="size-5" strokeWidth={1.8} />
        </span>
        <span>
          {count.data === undefined ? (
            <span className="block h-7 w-10 animate-pulse rounded-lg bg-secondary" />
          ) : (
            <CountUp
              value={count.data.totalItems}
              className="block text-[26px] leading-none font-bold tracking-tight tabular-nums"
            />
          )}
          <span className="mt-1 block text-[13.5px] text-muted-foreground">
            {label}
          </span>
        </span>
      </button>
    </m.li>
  );
}

function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <Badge variant={EMAIL_STATUS_VARIANT[status]}>
      {EMAIL_STATUS_LABEL[status]}
    </Badge>
  );
}

// Último error recortado; el texto completo, en el tooltip y en el detalle.
function ErrorSnippet({ error }: { error: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="relative z-10 mt-1 block max-w-56 truncate rounded text-[12px] text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        {error}
      </TooltipTrigger>
      <TooltipContent className="max-w-90 break-words">{error}</TooltipContent>
    </Tooltip>
  );
}

const finishedAt = (e: QueuedEmail) =>
  e.status === "Sent" ? e.sentAt : e.status === "Failed" ? e.failedAt : null;

function EmailsTable({
  items,
  selectedId,
  onOpen,
}: {
  items: QueuedEmail[];
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="hidden lg:block">
      <Table>
        <TableHeader className="bg-secondary/60">
          <TableRow>
            <TableHead>Para</TableHead>
            <TableHead>Asunto</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Intentos</TableHead>
            <TableHead className="hidden xl:table-cell">Creado</TableHead>
            <TableHead className="hidden 2xl:table-cell">
              Último intento
            </TableHead>
            <TableHead>Enviado o fallido</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((e) => {
            const done = finishedAt(e);
            return (
              <TableRow
                key={e.id}
                onClick={() => onOpen(e.id)}
                data-state={selectedId === e.id ? "selected" : undefined}
                className="cursor-pointer hover:bg-secondary/60"
              >
                <TableCell className="max-w-56">
                  {/* El destinatario es el botón que abre el detalle (teclado incluido). */}
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onOpen(e.id);
                    }}
                    className="block max-w-full truncate rounded text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {e.to}
                  </button>
                </TableCell>
                <TableCell className="max-w-72">
                  <span className="block truncate">{e.subject}</span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={e.status} />
                  {e.status === "Failed" && e.lastError && (
                    <ErrorSnippet error={e.lastError} />
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {e.attempts}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground xl:table-cell">
                  {formatDateTime(e.createdAt)}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground 2xl:table-cell">
                  {e.lastAttemptAt ? formatDateTime(e.lastAttemptAt) : "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {done ? formatDateTime(done) : "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// Móvil: una tarjeta por correo con lo esencial; el detalle, en el panel.
function EmailCards({
  items,
  onOpen,
}: {
  items: QueuedEmail[];
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-border-soft lg:hidden">
      {items.map((e) => (
        <li key={e.id}>
          <button
            type="button"
            onClick={() => onOpen(e.id)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left outline-none focus-visible:bg-secondary"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-[14px] font-semibold">
                  {e.to}
                </span>
                <StatusBadge status={e.status} />
              </span>
              <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                {e.subject}
              </span>
              <span className="mt-1 block text-[12px] text-muted-foreground">
                {formatDateTime(e.createdAt)} · {e.attempts}{" "}
                {e.attempts === 1 ? "intento" : "intentos"}
              </span>
              {e.status === "Failed" && e.lastError && (
                <span className="mt-1 block truncate text-[12px] text-destructive">
                  {e.lastError}
                </span>
              )}
            </span>
            <ChevronRight
              className="size-4 shrink-0 text-muted-foreground"
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
