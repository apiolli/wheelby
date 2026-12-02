import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";

// Paso plegable de la búsqueda en móvil ("Tipo", "Ciudad"): título, valor elegido y contenido.
export default function FoldStep({
  title,
  value,
  children,
}: {
  title: string;
  // Lo elegido, visible con el paso plegado ("Moto", "Santiago", "Cualquiera").
  value: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="mt-4 rounded-[20px] border border-border">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="flex h-14 w-full items-center justify-between gap-3 rounded-[20px] px-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-[15px] font-bold">{title}</span>
          <span className="flex min-w-0 items-center gap-2 text-[14px] text-muted-foreground">
            <span className="truncate">{value}</span>
            <ChevronDown
              className={cn(
                "size-4 shrink-0 transition-transform",
                open && "rotate-180",
              )}
              strokeWidth={2}
            />
          </span>
        </button>
      </h2>
      <div id={id} hidden={!open} className="px-4 pb-4">
        {children}
      </div>
    </section>
  );
}
