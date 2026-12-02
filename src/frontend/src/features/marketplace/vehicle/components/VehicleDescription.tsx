import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// A partir de aquí la descripción no cabe en 6 líneas y se ofrece "Mostrar más".
const LONG_CHARS = 320;
const LONG_LINES = 6;

// "Sobre este vehículo": la descripción del anfitrión como TEXTO PLANO (React escapa el
// contenido; nunca se renderiza como HTML), con sus saltos de línea. Recortada a 6 líneas; el
// texto completo, en un Dialog. Sin descripción, la sección no aparece.
export default function VehicleDescription({
  description,
}: {
  description: string | null;
}) {
  const [open, setOpen] = useState(false);
  const text = description?.trim();
  if (!text) return null;
  const long = text.length > LONG_CHARS || text.split("\n").length > LONG_LINES;

  return (
    <section aria-labelledby="vehicle-about" className="grid gap-3">
      <h2 id="vehicle-about" className="text-xl font-bold tracking-tight">
        Sobre este vehículo
      </h2>
      <p className="line-clamp-6 text-[15px] leading-relaxed whitespace-pre-line text-muted-foreground">
        {text}
      </p>
      {long && (
        <Button
          variant="link"
          className="h-auto justify-self-start p-0 font-semibold underline underline-offset-4"
          onClick={() => setOpen(true)}
        >
          Mostrar más
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Sobre este vehículo</DialogTitle>
          </DialogHeader>
          <p className="text-[15px] leading-relaxed whitespace-pre-line break-words">
            {text}
          </p>
        </DialogContent>
      </Dialog>
    </section>
  );
}
