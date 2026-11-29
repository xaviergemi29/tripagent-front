"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { voidChargeInputSchema } from "@/features/tour-dashboard/schemas/booking-resolution.schema";

interface VoidChargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Recibe el motivo ya validado (3 a 300 caracteres). */
  onConfirm: (reason: string) => void;
  amountFormatted: string;
  isSubmitting?: boolean;
}

/** Anular un cargo de la reserva (retención): pide el motivo y avisa que el total baja. */
export function VoidChargeModal({ isOpen, onClose, ...formProps }: VoidChargeModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !formProps.isSubmitting && onClose()}>
      <DialogContent className="sm:max-w-md">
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
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
        </div>
        <DialogTitle className="text-base font-bold text-slate-900">Anular cargo</DialogTitle>
      </div>
      <DialogDescription className="text-sm text-slate-600">
        La retención de <strong className="text-slate-900">{amountFormatted}</strong> dejará de
        sumarse al total de la reserva. El movimiento queda registrado.
      </DialogDescription>
      <div className="space-y-1">
        <Label htmlFor="void-charge-reason" className="text-xs font-bold text-slate-700">
          Motivo
        </Label>
        <Textarea
          id="void-charge-reason"
          rows={3}
          maxLength={300}
          value={reason}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          className="text-base sm:text-sm"
        />
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onClose}>
          Volver
        </Button>
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={handleConfirm}
          className="bg-amber-600 text-white hover:bg-amber-700"
        >
          {isSubmitting ? "Anulando..." : "Anular cargo"}
        </Button>
      </div>
    </>
  );
}
