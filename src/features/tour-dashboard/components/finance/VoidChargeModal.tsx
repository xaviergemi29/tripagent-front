"use client";

import { useState } from "react";
import { Info, ShieldOff, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { voidChargeInputSchema } from "@/features/tour-dashboard/schemas/booking-resolution.schema";

const REASON_MAX_LENGTH = 300;

interface VoidChargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Recibe el motivo ya validado (3 a 300 caracteres). */
  onConfirm: (reason: string) => void;
  amountFormatted: string;
  isSubmitting?: boolean;
  /** Titular de la reserva (contexto del subtítulo). */
  titularName?: string;
  /** Pasajero cuya baja generó la retención. */
  passengerName?: string | null;
}

/**
 * Anular una retención (cargo) de la reserva: perdonar o corregir una penalización. Pide el motivo
 * y avisa que baja el total sin mover caja.
 */
export function VoidChargeModal({ isOpen, onClose, ...formProps }: VoidChargeModalProps) {
  const isSubmitting = formProps.isSubmitting ?? false;
  // Con la petición en curso no se cierra: el resultado debe verse.
  const guardClose = (event: Event) => {
    if (isSubmitting) event.preventDefault();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={guardClose}
        onEscapeKeyDown={guardClose}
        className="w-[calc(100vw-24px)] gap-4 rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl sm:max-w-md sm:p-6"
      >
        <button
          type="button"
          aria-label="Cerrar"
          disabled={isSubmitting}
          onClick={onClose}
          className="absolute top-3 right-3 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 sm:top-4 sm:right-4"
        >
          <X className="h-4 w-4" />
        </button>
        {/* Componente interno: Radix lo desmonta al cerrar y cada apertura parte de cero. */}
        <VoidChargeForm {...formProps} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function VoidChargeForm({
  onClose,
  onConfirm,
  amountFormatted,
  isSubmitting = false,
  titularName,
  passengerName,
}: Omit<VoidChargeModalProps, "isOpen">) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    const parsed = voidChargeInputSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Motivo inválido");
      return;
    }
    onConfirm(parsed.data.reason);
  };

  return (
    <>
      <DialogHeader className="flex-row items-start gap-3 pr-10 text-left">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <ShieldOff aria-hidden className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <DialogTitle className="text-lg font-bold text-slate-900">Anular retención</DialogTitle>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
            {titularName
              ? `Reserva de ${titularName} · Perdonar o corregir penalización`
              : "Perdonar o corregir penalización aplicada"}
          </p>
        </div>
      </DialogHeader>

      <DialogDescription className="text-sm leading-relaxed text-slate-700">
        La retención de{" "}
        <strong className="whitespace-nowrap text-slate-900 tabular-nums">{amountFormatted}</strong>
        {passengerName ? ` (baja de ${passengerName})` : ""} se restará del total de la reserva.
      </DialogDescription>

      <p className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs leading-relaxed text-amber-950">
        <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Qué pasa al confirmar:</strong> baja lo que el cliente debe pagar (o queda saldo a
          favor si ya había liquidado). No registra salida de efectivo ni devolución; el movimiento
          anulado queda en el historial para auditoría.
        </span>
      </p>

      <div className="space-y-1">
        <Label htmlFor="void-charge-reason" className="text-xs font-bold text-slate-700">
          Motivo de la anulación
          <span className="font-normal text-slate-400">Obligatorio</span>
        </Label>
        <Textarea
          id="void-charge-reason"
          rows={3}
          maxLength={REASON_MAX_LENGTH}
          value={reason}
          placeholder="Ej. Se perdonó la penalización por acuerdo con el cliente o se capturó por error"
          aria-invalid={Boolean(error)}
          aria-describedby="void-charge-reason-help"
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          className="text-base sm:text-sm"
        />
        <div
          id="void-charge-reason-help"
          className="flex justify-between gap-3 text-[11px] text-slate-500"
        >
          <span>Mínimo 3 caracteres · Queda visible en el historial</span>
          <span className="tabular-nums">
            {reason.trim().length}/{REASON_MAX_LENGTH}
          </span>
        </div>
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          onClick={onClose}
          className="h-11 w-full sm:h-10 sm:w-auto"
        >
          Volver
        </Button>
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={handleConfirm}
          className="h-11 w-full bg-amber-600 text-white hover:bg-amber-700 sm:h-10 sm:w-auto"
        >
          {isSubmitting ? "Anulando..." : "Anular retención"}
        </Button>
      </div>
    </>
  );
}
