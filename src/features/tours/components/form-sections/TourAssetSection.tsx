"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { UploadCloud, Eye, FileText, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface TourAssetSectionProps {
  brochureFile: File | null;
  setBrochureFile: Dispatch<SetStateAction<File | null>>;
  existingBrochure: string | null;
  setExistingBrochure: Dispatch<SetStateAction<string | null>>;
  isProcessing: boolean;
}

export function TourAssetSection({
  brochureFile,
  setBrochureFile,
  existingBrochure,
  setExistingBrochure,
  isProcessing,
}: TourAssetSectionProps) {
  const getFilename = (): string => {
    if (brochureFile) return brochureFile.name;
    if (existingBrochure) {
      const rawName = existingBrochure.split("/").pop() || "itinerario.pdf";
      const isBackendGenerated = /^tour-[a-f0-9\-]+-\d+\.pdf$/i.test(rawName);
      return isBackendGenerated ? "itinerario_guardado.pdf" : rawName;
    }
    return "";
  };

  // Arrastrar y soltar (escritorio): resalta la zona mientras el archivo está encima.
  const [isDragging, setIsDragging] = useState(false);

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast.error("Solo se admiten archivos PDF");
    } else if (file.size > 5242880) {
      toast.error("El archivo supera el límite de 5MB");
    } else {
      setBrochureFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0]);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isProcessing) acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleDelete = () => {
    if (
      window.confirm(
        "¿Deseas quitar este folleto del tour? Tendrás que guardar los cambios para confirmar la eliminación.",
      )
    ) {
      setBrochureFile(null);
      setExistingBrochure(null);
    }
  };

  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-indigo-700">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50">
              <FileText className="h-5 w-5" />
            </div>
            <CardTitle className="text-base leading-snug font-semibold sm:text-lg">
              Folleto del Viaje (Opcional)
            </CardTitle>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold tracking-wider whitespace-nowrap text-slate-500 uppercase">
            PDF, Máx 5MB
          </span>
        </div>
        <CardDescription className="mt-1 text-sm text-slate-500">
          Sube el PDF con tu itinerario y políticas. Tus clientes podrán descargarlo directamente.
        </CardDescription>
      </CardHeader>
      <CardContent
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={isDragging ? "rounded-xl ring-2 ring-indigo-400 ring-offset-2" : undefined}
      >
        {existingBrochure || brochureFile ? (
          <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-500 shadow-sm">
                <FileText className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span
                  className="block truncate text-sm font-bold text-slate-700"
                  title={getFilename()}
                >
                  {getFilename()}
                </span>
                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  {brochureFile
                    ? `${(brochureFile.size / 1024 / 1024).toFixed(2)} MB • Listo para subir`
                    : "Publicado en el folleto"}
                </p>
              </div>
            </div>

            <div className="mt-3 flex w-full items-center gap-2.5 sm:mt-0 sm:w-auto sm:shrink-0">
              {existingBrochure && brochureFile === null && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 flex-1 bg-white text-xs sm:flex-none"
                  onClick={() => window.open(existingBrochure, "_blank")}
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5" /> Ver / Descargar
                </Button>
              )}

              <div className="relative flex-1 sm:flex-none">
                <input
                  type="file"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                  accept="application/pdf"
                  disabled={isProcessing}
                  onChange={handleFileChange}
                  aria-label="Reemplazar folleto PDF"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isProcessing}
                  className="pointer-events-none h-10 w-full bg-white text-xs"
                >
                  <UploadCloud className="mr-1.5 h-3.5 w-3.5" />{" "}
                  {isProcessing ? "Procesando..." : "Reemplazar"}
                </Button>
              </div>

              <Button
                aria-label="Quitar folleto PDF"
                type="button"
                variant="ghost"
                size="icon"
                disabled={isProcessing}
                className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                onClick={handleDelete}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center justify-center">
            <label
              className={`flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed transition-colors ${isDragging ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-slate-100"}`}
            >
              <div className="flex flex-col items-center justify-center pt-5 pb-6">
                <UploadCloud className="mb-3 h-8 w-8 text-slate-400" />
                <p className="mb-1 text-sm font-semibold text-slate-600">
                  Haz clic o arrastra el PDF aquí
                </p>
                <p className="text-xs font-medium text-slate-500">Solo formato .PDF hasta 5MB</p>
              </div>
              <input
                type="file"
                className="hidden"
                accept="application/pdf"
                onChange={handleFileChange}
              />
            </label>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
