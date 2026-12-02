import { useId, useState, type KeyboardEvent } from "react";
import { MapPin, RotateCw } from "lucide-react";
import { cn } from "cn";

import { Input } from "@/components/ui/input";
import { useMunicipalities } from "@/hooks/useMunicipalities";
import { findMunicipality, normalizeText } from "@/lib/text";
import type { Municipality } from "@/types/types";

const MAX_OPTIONS = 8;
const PICK_FROM_LIST = "Elige un municipio de la lista.";

interface MunicipalityPickerProps {
  // Nombre oficial elegido, o "".
  value: string;
  // Solo con un nombre oficial del catálogo, o "" si se borra o no coincide: nunca texto libre.
  onChange: (name: string) => void;
  required?: boolean;
  // Error de fuera (el formulario); tiene prioridad sobre el propio.
  error?: string;
  autoFocus?: boolean;
  id?: string;
  placeholder?: string;
  className?: string;
}

const matches = (m: Municipality, q: string) =>
  normalizeText(m.name).includes(q) || normalizeText(m.province).includes(q);

// RF-CAT-02: combobox con los 158 municipios (GET /cities). Filtra por nombre y por provincia,
// sin tildes ni mayúsculas. ↑ ↓ mueven, Enter elige, Escape cierra y Tab sale sin elegir.
export default function MunicipalityPicker({
  value,
  onChange,
  required,
  error,
  autoFocus,
  id: idProp,
  placeholder = "Ej.: Higüey",
  className,
}: MunicipalityPickerProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const listId = `${id}-list`;
  const messageId = `${id}-msg`;
  const cities = useMunicipalities();

  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [ownError, setOwnError] = useState<string>();

  // El valor cambió desde fuera (Quitar, otro filtro, precarga): el texto lo sigue.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
    setOwnError(undefined);
  }

  const q = normalizeText(text);
  const all = cities.data ?? [];
  const found = q ? all.filter((m) => matches(m, q)) : all;
  const options = found.slice(0, MAX_OPTIONS);
  const more = found.length > MAX_OPTIONS;
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));

  const choose = (m: Municipality) => {
    setText(m.name);
    setLastValue(m.name);
    setOpen(false);
    setOwnError(undefined);
    onChange(m.name);
  };

  // Al salir: un nombre del catálogo se acepta (con su forma oficial); vacío deja sin ciudad; lo
  // demás no se acepta.
  const settle = () => {
    setOpen(false);
    if (!q) {
      setOwnError(required ? PICK_FROM_LIST : undefined);
      if (value) {
        setLastValue("");
        onChange("");
      }
      return;
    }
    if (!cities.data) return;
    const exact = findMunicipality(cities.data, text);
    if (exact) {
      if (exact.name !== value || text !== exact.name) choose(exact);
      return;
    }
    setOwnError(PICK_FROM_LIST);
    if (value) {
      setLastValue("");
      onChange("");
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) =>
        options.length
          ? (Math.min(i, options.length - 1) + step + options.length) %
            options.length
          : 0,
      );
    } else if (e.key === "Enter") {
      if (open && options[activeIndex]) {
        // Elegir no envía el formulario que lo contiene.
        e.preventDefault();
        choose(options[activeIndex]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
    }
  };

  const message = error ?? ownError;
  const showList = open && Boolean(cities.data);

  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <MapPin
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <Input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showList && options[activeIndex]
              ? `${listId}-${activeIndex}`
              : undefined
          }
          aria-invalid={Boolean(message) || undefined}
          aria-describedby={messageId}
          aria-required={required || undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          placeholder={cities.isPending ? "Cargando municipios…" : placeholder}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
            setOwnError(undefined);
          }}
          onFocus={() => setOpen(true)}
          onBlur={settle}
          onKeyDown={onKeyDown}
          className={cn(className, "pl-10")}
        />
        {showList && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Municipios"
            className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-80 overflow-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-float"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2.5 text-[13.5px] text-muted-foreground">
                No encontramos ese municipio.
              </li>
            ) : (
              options.map((m, i) => (
                <li
                  key={m.name}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  // mousedown: elige antes de que el blur cierre la lista.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(m);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "cursor-pointer rounded-xl px-3 py-2 text-[14px]",
                    i === activeIndex && "bg-secondary",
                  )}
                >
                  <span className="font-semibold">{m.name}</span>
                  <span className="text-muted-foreground"> · {m.province}</span>
                </li>
              ))
            )}
            {more && (
              <li
                aria-hidden="true"
                className="px-3 pt-1.5 pb-1 text-[12.5px] text-muted-foreground"
              >
                Sigue escribiendo para afinar
              </li>
            )}
          </ul>
        )}
      </div>
      <p
        id={messageId}
        aria-live="polite"
        className={cn(
          "min-h-4.5 px-1 text-[12.5px]",
          message || cities.isError
            ? "text-destructive"
            : "text-muted-foreground",
        )}
      >
        {cities.isError ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            No pudimos cargar los municipios.
            <button
              type="button"
              onClick={() => cities.refetch()}
              className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-2 hover:underline"
            >
              <RotateCw className="size-3.5" aria-hidden="true" /> Reintentar
            </button>
          </span>
        ) : (
          message
        )}
      </p>
    </div>
  );
}
