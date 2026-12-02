import { useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  Cpu,
  Info,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { cn } from "cn";

import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import RangePicker from "@/features/reports/components/RangePicker";
import { AUDIT_RANGE, formatDayRange } from "@/features/reports/range";
import {
  ACTION_META,
  actionMeta,
  AUDIT_ACTIONS,
  AUDIT_FILTER_PARAMS,
  ENTITY_LABEL,
  SYSTEM_ACTOR_ID,
} from "@/lib/audit";
import { AUDIT_TYPE_SLUGS, type AuditTypeSlug } from "@/lib/schemas";
import type { AuditEntityType, AuditFilters, UserSummary } from "@/types/types";

// Errores por filtro de un 400 (fields de toApiError), con la clave en minúsculas.
export type AuditFieldErrors = Partial<
  Record<
    "userid" | "entitytype" | "entityid" | "action" | "from" | "to",
    string
  >
>;

const TYPE_OPTIONS: { slug: AuditTypeSlug | "todos"; label: string }[] = [
  { slug: "todos", label: "Todos los tipos" },
  { slug: "usuario", label: ENTITY_LABEL.User },
  { slug: "solicitud", label: ENTITY_LABEL.PermissionRequest },
  { slug: "documento", label: ENTITY_LABEL.Document },
];

const ALL_ACTIONS = "todas";

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const pill =
  "inline-flex h-10 min-w-0 items-center gap-2 rounded-full border border-border bg-background px-4 text-[13.5px] outline-none transition-colors hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-foreground";

// Barra de filtros de la auditoría, con el mismo lenguaje que Usuarios y Correos. Todo se
// escribe en la URL; cambiar un filtro vuelve a la página 1.
export default function AuditFilterBar({
  filters,
  users,
  entityChip,
  errors,
}: {
  filters: AuditFilters;
  users: UserSummary[] | undefined;
  // Texto del chip de la entidad ("Usuario: Ana Pérez"), si hay filtro de entidad.
  entityChip: string | undefined;
  errors: AuditFieldErrors;
}) {
  const [params, setParams] = useSearchParams();

  const setParam = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value === null) next.delete(key);
      else next.set(key, value);
    next.delete("pagina");
    setParams(next);
  };

  const typeSlug =
    (Object.keys(AUDIT_TYPE_SLUGS) as AuditTypeSlug[]).find(
      (slug) => AUDIT_TYPE_SLUGS[slug] === filters.entityType,
    ) ?? "todos";

  // Cambiar a un tipo que no corresponde a la acción elegida limpia la acción.
  const setType = (slug: string) => {
    const type =
      slug === "todos" ? undefined : AUDIT_TYPE_SLUGS[slug as AuditTypeSlug];
    const actionType = filters.action
      ? actionMeta(filters.action).entityType
      : undefined;
    setParam({
      tipo: slug === "todos" ? null : slug,
      ...(type && actionType !== undefined && actionType !== type
        ? { accion: null }
        : {}),
    });
  };

  const actor = filters.userId
    ? filters.userId === SYSTEM_ACTOR_ID
      ? "Sistema"
      : (users?.find((u) => u.id === filters.userId)?.fullName ??
        `#${filters.userId.slice(0, 8)}`)
    : undefined;

  const chips: { key: string; label: string; remove: Record<string, null> }[] =
    [];
  if (actor)
    chips.push({
      key: "usuario",
      label: `Actuó: ${actor}`,
      remove: { usuario: null },
    });
  if (filters.entityType)
    chips.push({
      key: "tipo",
      label: ENTITY_LABEL[filters.entityType],
      remove: { tipo: null },
    });
  if (entityChip)
    chips.push({
      key: "entidad",
      label: entityChip,
      remove: { entidad: null },
    });
  if (filters.action)
    chips.push({
      key: "accion",
      label: actionMeta(filters.action).label,
      remove: { accion: null },
    });
  if (filters.from && filters.to)
    chips.push({
      key: "fechas",
      label: formatDayRange({ from: filters.from, to: filters.to }),
      remove: { desde: null, hasta: null },
    });

  const clearAll = () => {
    const next = new URLSearchParams(params);
    for (const key of [...AUDIT_FILTER_PARAMS, "pagina"]) next.delete(key);
    setParams(next);
  };

  return (
    <div className="mb-5 grid gap-4 rounded-2xl border border-border-soft bg-background p-4 md:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
        <Field error={errors.userid}>
          <ActorPicker
            value={filters.userId}
            label={actor}
            users={users}
            onChange={(id) => setParam({ usuario: id })}
          />
        </Field>
        <Field error={errors.entitytype}>
          <Select
            value={typeSlug}
            items={TYPE_OPTIONS.map((o) => ({ value: o.slug, label: o.label }))}
            onValueChange={(v) => setType(String(v))}
          >
            <SelectTrigger
              aria-label="Filtrar por tipo de entidad"
              className="w-full bg-background lg:w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.slug} value={o.slug}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field error={errors.action}>
          <ActionSelect
            value={filters.action}
            entityType={filters.entityType}
            onChange={(action) => setParam({ accion: action })}
          />
        </Field>
      </div>

      <Field error={errors.from ?? errors.to}>
        <RangePicker
          config={AUDIT_RANGE}
          label="Período del historial"
          note={
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex items-center gap-1 rounded underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                Días en UTC
                <Info className="size-3.5" strokeWidth={2} />
              </TooltipTrigger>
              <TooltipContent>
                Desde las 20:00 de República Dominicana ya es el día siguiente
                en UTC.
              </TooltipContent>
            </Tooltip>
          }
        />
      </Field>

      {(chips.length > 0 || errors.entityid) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border-soft pt-4">
          <span className="text-[12.5px] text-muted-foreground">
            Filtros activos:
          </span>
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex h-8 max-w-full items-center gap-1 rounded-full bg-secondary pr-1 pl-3 text-[12.5px] font-semibold"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                onClick={() => setParam(chip.remove)}
                aria-label={`Quitar el filtro ${chip.label}`}
                className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" strokeWidth={2.2} />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="ml-1 rounded text-[13px] font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Limpiar filtros
          </button>
          {errors.entityid && (
            <p role="alert" className="w-full text-[12.5px] text-destructive">
              {errors.entityid}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Un control con su error del servidor debajo (sin vaciar la tabla anterior).
function Field({ error, children }: { error?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1">
      {children}
      {error && (
        <p role="alert" className="px-1 text-[12.5px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Persona que actuó: búsqueda por nombre o correo sobre todas las cuentas, más "Sistema".
function ActorPicker({
  value,
  label,
  users,
  onChange,
}: {
  value: string | undefined;
  label: string | undefined;
  users: UserSummary[] | undefined;
  onChange: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = normalize(query.trim());
  const matches = (users ?? [])
    .filter(
      (u) =>
        !q ||
        normalize(u.fullName).includes(q) ||
        u.email.toLowerCase().includes(q),
    )
    .slice(0, 50);

  const pick = (id: string | null) => {
    onChange(id);
    setOpen(false);
  };

  const option = (id: string | null, content: ReactNode, key: string) => (
    <li key={key} role="presentation">
      <button
        type="button"
        role="option"
        aria-selected={(value ?? null) === id}
        onClick={() => pick(id)}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] outline-none hover:bg-secondary focus-visible:bg-secondary"
      >
        <span className="min-w-0 flex-1">{content}</span>
        {(value ?? null) === id && (
          <Check className="size-4 shrink-0 text-primary" strokeWidth={2.2} />
        )}
      </button>
    </li>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setQuery("");
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Filtrar por persona que actuó"
            className={cn(pill, "w-full justify-between lg:w-64")}
          />
        }
      >
        <span className="flex min-w-0 items-center gap-2">
          <UserRound className="size-4 shrink-0" strokeWidth={1.8} />
          <span className="truncate">{label ?? "Cualquier persona"}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(calc(100vw-2rem),22rem)] p-2"
      >
        <label className="relative block p-1">
          <span className="sr-only">Buscar por nombre o correo</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={2}
          />
          <Input
            autoFocus
            type="search"
            placeholder="Buscar por nombre o correo"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 rounded-full pl-10"
          />
        </label>
        <ul
          role="listbox"
          aria-label="Persona que actuó"
          className="mt-1 max-h-72 overflow-y-auto"
        >
          {!q && option(null, "Cualquier persona", "todos")}
          {(!q || "sistema".includes(q)) &&
            option(
              SYSTEM_ACTOR_ID,
              <span className="flex items-center gap-2">
                <Cpu
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.9}
                />
                Sistema
              </span>,
              "sistema",
            )}
          {matches.map((u) =>
            option(
              u.id,
              <>
                <span className="block truncate font-semibold">
                  {u.fullName}
                </span>
                <span className="block truncate text-[12.5px] text-muted-foreground">
                  {u.email}
                </span>
              </>,
              u.id,
            ),
          )}
          {users && matches.length === 0 && q && !"sistema".includes(q) && (
            <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              Nadie coincide con “{query.trim()}”.
            </li>
          )}
          {!users && (
            <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              Cargando cuentas…
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

// Acción, agrupada por tipo. Con un tipo elegido, solo sus acciones.
function ActionSelect({
  value,
  entityType,
  onChange,
}: {
  value: string | undefined;
  entityType: AuditEntityType | undefined;
  onChange: (action: string | null) => void;
}) {
  const types = (Object.keys(ENTITY_LABEL) as AuditEntityType[]).filter(
    (t) => !entityType || t === entityType,
  );
  const known = value ? Object.hasOwn(ACTION_META, value) : true;
  const items = [
    { value: ALL_ACTIONS, label: "Todas las acciones" },
    ...AUDIT_ACTIONS.map((a) => ({ value: a, label: ACTION_META[a].label })),
    // Una acción de la URL que el cliente no conoce: se muestra tal cual.
    ...(value && !known ? [{ value, label: value }] : []),
  ];

  return (
    <Select
      value={value ?? ALL_ACTIONS}
      items={items}
      onValueChange={(v) => onChange(v === ALL_ACTIONS ? null : String(v))}
    >
      <SelectTrigger
        aria-label="Filtrar por acción"
        className="w-full bg-background lg:w-auto [&>span]:truncate"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_ACTIONS}>Todas las acciones</SelectItem>
        {value && !known && <SelectItem value={value}>{value}</SelectItem>}
        {types.map((type) => (
          <SelectGroup key={type}>
            <SelectLabel>{ENTITY_LABEL[type]}</SelectLabel>
            {AUDIT_ACTIONS.filter(
              (a) => ACTION_META[a].entityType === type,
            ).map((a) => (
              <SelectItem key={a} value={a}>
                {ACTION_META[a].label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
