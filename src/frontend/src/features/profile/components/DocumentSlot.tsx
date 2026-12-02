import { useId, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, LoaderCircle, Upload, X } from "lucide-react";
import { cn } from "cn";

import { errorMessage } from "@/api/errors";
import { listDocuments, uploadDocument } from "@/api/wheelby.api";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBytes } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { DOCUMENT_ACCEPT, typedDocumentSchema } from "@/lib/schemas";
import { showToast } from "@/stores/session.store";

// Hasta 100 documentos propios para elegir; cuelga de ["documents"], así que subir o borrar en
// "Mis documentos" también la refresca.
const ALL_DOCUMENTS = [...queryKeys.documents(), "slot"] as const;

interface DocumentSlotProps {
  label: string;
  allowedContentTypes: string[];
  // id del documento elegido, o null.
  value: string | null;
  onChange: (id: string | null) => void;
  error?: string;
}

// Un "hueco" para un documento que pide una solicitud (cédula, licencia, matrícula): se elige uno
// ya subido o se sube uno nuevo, con las mismas reglas que "Mis documentos" (PDF o imagen, 10 MB).
export default function DocumentSlot({
  label,
  allowedContentTypes,
  value,
  onChange,
  error,
}: DocumentSlotProps) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const documents = useQuery({
    queryKey: ALL_DOCUMENTS,
    queryFn: () => listDocuments(1, 100),
  });
  const options = (documents.data?.items ?? []).filter((d) =>
    allowedContentTypes.includes(d.contentType),
  );
  const chosen = options.find((d) => d.id === value);

  const upload = useMutation({
    mutationFn: (file: File) => uploadDocument(file),
    onSuccess: ({ id: newId }, file) => {
      showToast(`Subimos ${file.name}`);
      onChange(newId);
      return queryClient.invalidateQueries({ queryKey: queryKeys.documents() });
    },
    onError: (err) => showToast(errorMessage(err)),
  });

  const pick = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    const check = typedDocumentSchema.safeParse(file);
    if (!check.success) {
      showToast(check.error.issues[0].message);
      return;
    }
    upload.mutate(check.data);
  };

  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-msg`}
      className={cn(
        "grid gap-3 rounded-2xl border p-4",
        error ? "border-destructive bg-destructive-soft" : "border-border",
      )}
    >
      <p id={`${id}-label`} className="text-[14px] font-semibold">
        {label}
      </p>

      {chosen ? (
        <div className="flex items-center gap-3 rounded-xl bg-secondary px-3 py-2.5">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-[14px]">
            {chosen.fileName}
            <span className="text-muted-foreground">
              {" "}
              · {formatBytes(chosen.sizeBytes)}
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 rounded-full"
            aria-label={`Quitar ${chosen.fileName}`}
            onClick={() => onChange(null)}
          >
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.length > 0 && (
            <Select
              value={value ?? ""}
              items={options.map((d) => ({ value: d.id, label: d.fileName }))}
              onValueChange={(v) => onChange(v ? String(v) : null)}
            >
              <SelectTrigger
                aria-label={`Elegir un documento para ${label}`}
                className="min-w-0 flex-1 bg-background"
              >
                <SelectValue placeholder="Elegir de mis documentos" />
              </SelectTrigger>
              <SelectContent>
                {options.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.fileName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            disabled={upload.isPending}
            aria-busy={upload.isPending}
          >
            {upload.isPending ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <Upload />
            )}
            {upload.isPending ? "Subiendo…" : "Subir archivo"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            accept={DOCUMENT_ACCEPT}
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
      )}

      <p
        id={`${id}-msg`}
        className={cn(
          "text-[12.5px]",
          error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {error ?? "PDF, JPG o PNG · hasta 10 MB"}
      </p>
    </div>
  );
}
