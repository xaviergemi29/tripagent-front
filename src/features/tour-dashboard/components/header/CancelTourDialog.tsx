"use client";

import { useState } from "react";
import { AlertTriangle, Banknote, Eye, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  type Currency,
  TOUR_CANCELLATION_NOTE_MAX_LENGTH,
  TOUR_CANCELLATION_REASONS,
  type TourCancellationReason,
} from "@/shared/constants/domain.constants";
import { TOUR_CANCELLATION_REASON_DICT } from "@/shared/utils/config/status-dictionaries.config";
import { formatCurrency } from "@/shared/utils/currency.util";
import { useCancelTour } from "@/features/tour-dashboard/hooks/useTourDashboard";
import type { TourCancellationAmounts } from "@/features/tour-dashboard/utils/tour-cancellation.util";

interface CancelTourDialogProps extends TourCancellationAmounts {
  tourId: string;
  tourTitle: string;
  /** Reservas activas que se cancelarán. */
  activeBookings: number;
  currency: Currency;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const describeBookingsImpact = (activeBookings: number): string => {
  if (activeBookings === 0) return "No hay reservas activas en este tour.";
  if (activeBookings === 1) {
    return "Se cancelará 1 reserva activa sin cobrar penalización y se liberarán sus lugares.";
  }
  return `Se cancelarán ${activeBookings} reservas activas sin cobrar penalización y se liberarán sus lugares.`;
};

const REFUNDS_HINT = "Registra cada entrega en «Reembolsos» conforme regreses el dinero.";

/**
 * Cancelación del tour por la agencia (regla 18): motivo de una lista fija y nota interna opcional.
 * Es definitiva: cancela todas las reservas activas sin penalización nueva y libera sus lugares.
 * Las retenciones de bajas anteriores se conservan (PQ-C6, Opción A), así que el monto por devolver
 * es `refundableAmount` (OBS-049), no todo lo cobrado.
 */
export function CancelTourDialog({
  tourId,
  tourTitle,
  activeBookings,
  collectedAmount,
  refundableAmount,
  retainedAmount,
  currency,
  open,
  onOpenChange,
}: CancelTourDialogProps) {
  const [reason, setReason] = useState<TourCancellationReason | null>(null);
  const [note, setNote] = useState("");
  const { mutate: cancelTour, isPending } = useCancelTour();

  const money = (value: number) => formatCurrency(value, { currency });

  const close = (nextOpen: boolean) => {
    if (!nextOpen && isPending) return;
    if (!nextOpen) {
      setReason(null);
      setNote("");
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = () => {
    if (!reason) return;
    cancelTour({ tourId, reason, note: note.trim() || null }, { onSuccess: () => close(false) });
  };

  const refundExplanation =
    refundableAmount > 0
      ? retainedAmount > 0
        ? `De los ${money(collectedAmount)} cobrados, se conservan ${money(retainedAmount)} de retenciones por bajas anteriores. ${REFUNDS_HINT}`
        : `Corresponde al total abonado por las reservas activas. ${REFUNDS_HINT}`
      : retainedAmount > 0
        ? `No hay devoluciones pendientes: los ${money(collectedAmount)} cobrados corresponden a retenciones por bajas anteriores.`
        : "No hay devoluciones pendientes porque aún no se han registrado abonos.";

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-h-[90dvh] gap-3.5 overflow-y-auto sm:max-w-lg sm:gap-3"
        showCloseButton={!isPending}
        onInteractOutside={(e) => isPending && e.preventDefault()}
        onEscapeKeyDown={(e) => isPending && e.preventDefault()}
      >
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" aria-hidden />
            Cancelar tour
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-600">
            «{tourTitle}» se cancelará de forma definitiva. Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-1.5 rounded-xl border border-red-100 bg-red-50/60 p-3.5 text-sm text-red-900 sm:text-xs">
          <li>• {describeBookingsImpact(activeBookings)}</li>
          <li>
            • El folleto dejará de estar público y ya no se podrán registrar nuevos abonos en el
            tour.
          </li>
        </ul>

        <section
          aria-label="Dinero por devolver a viajeros"
          className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Banknote className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              Dinero por devolver a viajeros
            </span>
            <span
              data-testid="cancel-tour-refundable"
              className="text-base font-bold whitespace-nowrap text-slate-900 tabular-nums"
            >
              {money(refundableAmount)}
            </span>
          </div>
          <p className="text-sm text-slate-600 sm:text-xs">{refundExplanation}</p>
        </section>

        <fieldset className="space-y-2" disabled={isPending}>
          <legend className="text-xs font-bold tracking-wider text-slate-700 uppercase">
            Motivo de la cancelación *
          </legend>
          <div role="radiogroup" aria-label="Motivo de la cancelación" className="grid gap-2">
            {TOUR_CANCELLATION_REASONS.map((option) => {
              const selected = reason === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setReason(option)}
                  className={cn(
                    "flex min-h-[44px] items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[38px]",
                    selected
                      ? "border-red-400 bg-red-50 font-semibold text-red-800 ring-1 ring-red-300"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-red-600" : "border-slate-300",
                    )}
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-red-600" />}
                  </span>
                  {TOUR_CANCELLATION_REASON_DICT[option]}
                </button>
              );
            })}
          </div>
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
            El viajero verá este motivo al abrir su enlace de reserva.
          </p>
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="cancel-note" className="text-xs font-semibold text-slate-700">
            Nota interna <span className="font-normal text-slate-400">(opcional)</span>
          </Label>
          <Textarea
            id="cancel-note"
            value={note}
            maxLength={TOUR_CANCELLATION_NOTE_MAX_LENGTH}
            onChange={(e) => setNote(e.target.value)}
            disabled={isPending}
            placeholder="Ej. Protección Civil cerró el acceso a la sierra"
            className="min-h-[58px] text-base sm:text-sm"
          />
          <p className="flex justify-between text-xs text-slate-500">
            <span>Solo la ve tu equipo.</span>
            <span className="tabular-nums">
              {note.length} / {TOUR_CANCELLATION_NOTE_MAX_LENGTH}
            </span>
          </p>
        </div>

        <DialogFooter className="gap-2.5 sm:gap-3">
          <Button
            variant="outline"
            onClick={() => close(false)}
            disabled={isPending}
            className="min-h-[44px] sm:min-h-9"
          >
            Volver
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!reason || isPending}
            className="min-h-[44px] bg-red-600 text-white hover:bg-red-700 sm:min-h-9"
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {isPending ? "Cancelando tour..." : "Cancelar tour definitivamente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
