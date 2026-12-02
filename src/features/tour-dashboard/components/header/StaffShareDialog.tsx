"use client";

import { useState } from "react";
import { AlertTriangle, ExternalLink, Link2, Loader2, RefreshCw, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { copyToClipboard } from "@/shared/utils/clipboard";
import { buildStaffShareUrl, buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import {
  formatForDateInput,
  formatMexicoDateTime,
  formatSpanishLongDate,
} from "@/shared/utils/tour-date.util";
import type { StaffShareLinkOutput } from "../../schemas/tour-dashboard.schema";
import { useGenerateStaffShare, useRevokeStaffShare } from "../../hooks/useStaffShare";

interface StaffShareDialogProps {
  tourId: string;
  tourTitle: string;
  /** Salida del tour (ISO): va en el mensaje de WhatsApp. */
  departureDate: string;
  /** Enlace vigente del dashboard (`staffShare`); `null` si no hay. */
  staffShare: StaffShareLinkOutput | null;
  /**
   * Falso con la cuenta en Modo Solo Lectura: se puede copiar un enlace que ya existe, pero no
   * generar, regenerar ni desactivar (la API respondería 402).
   */
  canManage: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type PendingConfirm = "regenerate" | "revoke" | null;

/**
 * Lista de abordaje para el coordinador (`/s/[token]`): enlace + PIN de 4 dígitos que la agencia
 * comparte por separado. El coordinador no necesita cuenta; su acceso dura 48 h en su navegador.
 */
export function StaffShareDialog({
  tourId,
  tourTitle,
  departureDate,
  staffShare,
  canManage,
  open,
  onOpenChange,
}: StaffShareDialogProps) {
  const [confirm, setConfirm] = useState<PendingConfirm>(null);
  const { mutate: generate, isPending: isGenerating } = useGenerateStaffShare(tourId);
  const { mutate: revoke, isPending: isRevoking } = useRevokeStaffShare(tourId);
  const isBusy = isGenerating || isRevoking;

  const url = staffShare ? buildStaffShareUrl(staffShare.token) : null;
  const expiresAt = staffShare ? formatMexicoDateTime(staffShare.expiresAt) : "";

  const handleCopy = async (link: string) => {
    const copied = await copyToClipboard(link);
    if (copied) toast.success("Enlace copiado");
    else toast.error("No se pudo copiar el enlace");
  };

  const pin = staffShare?.pin ?? null;
  // Un enlace anterior al PIN no puede abrirse: hay que regenerarlo para tener uno.
  const isExpired = Boolean(staffShare?.isExpired);
  const needsRegeneration = Boolean(staffShare && !isExpired && pin === null);
  const departureLabel = formatSpanishLongDate(formatForDateInput(departureDate));

  const whatsappUrl =
    url && pin
      ? // Sin teléfono: wa.me abre el selector de contacto de WhatsApp.
        buildWhatsAppUrl(null, {
          message: `Hola, te comparto la lista de abordaje y el croquis de *${tourTitle}* (${departureLabel}):\n\nEnlace: ${url}\nPIN de acceso: *${pin}*`,
        })
      : null;

  const handleCopyPin = async (value: string) => {
    const copied = await copyToClipboard(value);
    if (copied) toast.success("PIN copiado");
    else toast.error("No se pudo copiar el PIN");
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Lista de abordaje para coordinador</DialogTitle>
            <DialogDescription>
              Comparte el enlace y el PIN con tu coordinador o guía. Desde su celular podrá pasar
              lista, ver el croquis, consultar adeudos y contactar pasajeros sin crear cuenta.
            </DialogDescription>
          </DialogHeader>

          {!staffShare || !url ? (
            <Button
              className="h-11 w-full bg-indigo-600 text-white hover:bg-indigo-700"
              disabled={isBusy}
              onClick={() => generate()}
            >
              {isGenerating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-2 h-4 w-4" />
              )}
              Generar enlace
            </Button>
          ) : (
            <div className="space-y-4">
              {isExpired || needsRegeneration ? (
                <div
                  role="alert"
                  className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                >
                  <p className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      {isExpired
                        ? canManage
                          ? "Este enlace venció y ya no permite ver la lista de abordaje ni el croquis. Regenéralo para compartir uno nuevo."
                          : "Este enlace venció y ya no permite ver la lista de abordaje ni el croquis. Pide a un administrador que lo regenere."
                        : canManage
                          ? "Este enlace se creó antes de activar el PIN de seguridad. Presiona «Regenerar enlace» para generar su PIN de 4 dígitos y habilitar el acceso."
                          : "Este enlace se creó antes de activar el PIN de seguridad. Pide a un administrador que lo regenere para habilitar el acceso."}
                    </span>
                  </p>
                  {canManage && (
                    <Button
                      type="button"
                      className="h-11 w-full bg-indigo-600 text-white hover:bg-indigo-700 sm:h-10"
                      disabled={isBusy}
                      onClick={() => generate()}
                    >
                      {isGenerating ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="mr-2 h-4 w-4" />
                      )}
                      Regenerar enlace
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Input
                      readOnly
                      aria-label="Enlace para staff"
                      value={url}
                      onFocus={(event) => event.currentTarget.select()}
                      className="text-base sm:text-sm"
                    />
                    <p className="text-xs text-slate-500">Vigente hasta {expiresAt} (hora CDMX)</p>
                  </div>

                  {pin && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">PIN de acceso</p>
                          <p
                            aria-label={`PIN de acceso ${pin.split("").join(" ")}`}
                            className="font-mono text-3xl font-bold tracking-[0.35em] text-slate-900"
                          >
                            {pin}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void handleCopyPin(pin)}
                        >
                          <Copy className="mr-2 h-4 w-4" /> Copiar PIN
                        </Button>
                      </div>
                      <p className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-slate-700">
                        <strong>¿Cómo funciona el PIN?</strong> Tu coordinador solo lo ingresa una
                        vez en su celular y su acceso queda guardado por 48 horas. Si abre el enlace
                        en otro teléfono o navegador, o si regeneras el enlace, tendrá que escribir
                        el nuevo PIN.
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    {whatsappUrl && (
                      <Button
                        asChild
                        className="h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:h-10"
                      >
                        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                          <WhatsAppIcon className="mr-2 h-4 w-4" /> Enviar por WhatsApp
                        </a>
                      </Button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 sm:h-10"
                        onClick={() => void handleCopy(url)}
                      >
                        <Copy className="mr-2 h-4 w-4" /> Copiar enlace
                      </Button>
                      <Button asChild variant="outline" className="h-11 sm:h-10">
                        <a href={url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-2 h-4 w-4" /> Abrir enlace
                        </a>
                      </Button>
                    </div>
                  </div>

                  {canManage && (
                    <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 sm:h-10"
                        disabled={isBusy}
                        onClick={() => setConfirm("regenerate")}
                      >
                        <RefreshCw className="mr-2 h-4 w-4" /> Regenerar enlace
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 sm:h-10"
                        disabled={isBusy}
                        onClick={() => setConfirm("revoke")}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Desactivar enlace
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        isOpen={confirm === "regenerate"}
        onOpenChange={(next) => !next && setConfirm(null)}
        title="¿Regenerar el enlace?"
        description="El enlace y el PIN anteriores dejarán de funcionar, también para quien ya los abrió. Úsalo si cambió el coordinador."
        confirmText="Regenerar"
        onConfirm={() => generate()}
      />
      <ConfirmDialog
        isOpen={confirm === "revoke"}
        onOpenChange={(next) => !next && setConfirm(null)}
        title="¿Desactivar el enlace?"
        description="El enlace dejará de mostrar la lista de abordaje y el croquis. Podrás generar uno nuevo cuando quieras."
        confirmText="Desactivar"
        isDestructive
        onConfirm={() => revoke()}
      />
    </>
  );
}
