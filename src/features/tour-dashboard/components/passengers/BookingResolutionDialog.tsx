"use client";

import { useState } from "react";
import { AlertCircle, Crown, UserMinus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NumericInput } from "@/components/shared/NumericInput";
import { cn } from "@/lib/utils";
import type {
  BookingLedgerOutput,
  TitularRowOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import type { BookingResolutionInput } from "@/features/tour-dashboard/schemas/booking-resolution.schema";
import {
  getResolutionAmountsError,
  getResolutionAvailable,
  getResolutionCap,
  previewBookingResolution,
  RESOLUTION_MODE,
  type ResolutionMode,
} from "@/features/tour-dashboard/utils/booking-resolution.util";
import {
  EXCHANGE_RATE_DECIMALS,
  hasAtMostDecimals,
} from "@/features/tour-dashboard/utils/exchange-rate.util";
import {
  CANCELLATION_RESOLUTION_TYPE,
  CANCELLATION_RESOLUTION_TYPES,
  type CancellationResolutionType,
  type Currency,
  CURRENCY,
  DEFAULT_CURRENCY,
  PAYMENT_METHOD,
  PAYMENT_METHODS,
  type PaymentMethod,
} from "@/shared/constants/domain.constants";
import {
  CANCELLATION_RESOLUTION_DICT,
  PAYMENT_METHOD_LABEL_DICT,
} from "@/shared/utils/config/status-dictionaries.config";
import { formatCurrency } from "@/shared/utils/currency.util";

export interface PromoteCandidate {
  id: string;
  fullName: string;
  /** Menor de edad (lo calcula la API): se muestra sin poder elegirse. */
  isMinor?: boolean;
}

interface BookingResolutionDialogProps {
  isOpen: boolean;
  mode: ResolutionMode;
  /** Grupo de la reserva: su `ledger` alimenta topes y vista previa. */
  titular?: TitularRowOutput;
  /** Pasajero que sale (baja) o titular (cancelación total). */
  passengerName?: string;
  seatLabel?: string | null;
  tourCurrency?: Currency;
  isSubmitting?: boolean;
  onConfirm: (resolution: BookingResolutionInput) => void;
  onClose: () => void;
  /**
   * Baja del titular: primero se elige al nuevo titular entre los acompañantes (la API exige un
   * adulto y responde 400 con un menor). Sin candidatos no hay paso de promoción.
   */
  promoteCandidates?: PromoteCandidate[];
  onPromote?: (travelerId: string) => Promise<unknown>;
  isPromoting?: boolean;
  /** Todos los acompañantes son menores: pasa a la cancelación total de la reserva. */
  onCancelBookingInstead?: () => void;
}

/**
 * Modal único para cancelar lugares (baja de un pasajero o cancelación total de la reserva) y
 * resolver el dinero disponible: retener como penalización, dejarlo en la reserva o devolverlo
 * (montos combinables). La vista previa usa el espejo de la ecuación de la API
 * (`previewBookingResolution`); la API valida y aplica.
 */
export function BookingResolutionDialog(props: BookingResolutionDialogProps) {
  const { isOpen, isSubmitting = false, isPromoting = false, onClose } = props;
  const isBusy = isSubmitting || isPromoting;
  // Con la petición en curso no se cierra: el resultado debe verse.
  const guardClose = (event: Event) => {
    if (isBusy) event.preventDefault();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onInteractOutside={guardClose}
        onEscapeKeyDown={guardClose}
        className="max-h-[92vh] gap-0 overflow-y-auto rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl sm:max-w-xl md:p-7"
      >
        <button
          type="button"
          aria-label="Cerrar"
          disabled={isBusy}
          onClick={onClose}
          className="absolute top-5 right-5 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>
        {/* Componente interno: Radix lo desmonta al cerrar y cada apertura parte de cero. */}
        <ResolutionFlow {...props} />
      </DialogContent>
    </Dialog>
  );
}

/** Libro de la reserva; con respuestas anteriores (sin `ledger`) se arma con los totales del grupo. */
const resolveGroupLedger = (titular?: TitularRowOutput): BookingLedgerOutput =>
  titular?.ledger ?? {
    seats: titular?.groupSize ?? 0,
    unitPrice: titular?.unitPrice ?? 0,
    baseActive: (titular?.groupSize ?? 0) * (titular?.unitPrice ?? 0),
    charges: [],
    chargesTotal: titular?.retainedPenaltyTotal ?? 0,
    totalObligation: (titular?.paidAmount ?? 0) + (titular?.balance ?? 0),
    netPaid: titular?.paidAmount ?? 0,
    balance: titular?.balance ?? 0,
    refundableSurplus: titular?.refundableSurplus ?? 0,
  };

function ResolutionFlow({
  mode,
  titular,
  passengerName,
  seatLabel,
  tourCurrency,
  isSubmitting = false,
  onConfirm,
  onClose,
  promoteCandidates = [],
  onPromote,
  isPromoting = false,
  onCancelBookingInstead,
}: BookingResolutionDialogProps) {
  const currency = tourCurrency ?? DEFAULT_CURRENCY;
  const isUSD = currency === CURRENCY.USD;
  const money = (value: number) => formatCurrency(value, { currency });
  const isCancelBooking = mode === RESOLUTION_MODE.CANCEL_BOOKING;

  const [newTitularId, setNewTitularId] = useState<string | null>(null);
  const [isPromoted, setIsPromoted] = useState(false);
  const [resolutionType, setResolutionType] = useState<CancellationResolutionType | null>(null);
  const [retentionAmount, setRetentionAmount] = useState(0);
  const [refundAmount, setRefundAmount] = useState(0);
  const [retentionMxn, setRetentionMxn] = useState(0);
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>(PAYMENT_METHOD.TRANSFER);
  const [refundReference, setRefundReference] = useState("");
  const [refundCollected, setRefundCollected] = useState(0);
  const [refundRate, setRefundRate] = useState(0);
  const [reason, setReason] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  const ledger = resolveGroupLedger(titular);
  const available = getResolutionAvailable(ledger);
  const cap = getResolutionCap(ledger, mode);
  const hasMoney = available > 0;

  // Paso previo: el titular no se da de baja sin otro titular (la API responde 409).
  if (promoteCandidates.length > 0 && !isPromoted) {
    const confirmPromotion = async () => {
      if (!newTitularId || !onPromote) return;
      try {
        await onPromote(newTitularId);
        setIsPromoted(true);
      } catch {
        // El hook ya avisó con un toast (p. ej. 400 por menor de edad); se queda en este paso.
      }
    };
    const hasAdultCandidate = promoteCandidates.some((candidate) => !candidate.isMinor);
    return (
      <>
        <DialogHeader className="flex-row items-start gap-3 pr-10">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle className="text-lg font-bold text-slate-900">
              Elige al nuevo titular
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs leading-relaxed text-slate-500 md:text-sm">
              {passengerName} es el titular. Antes de darlo de baja, elige qué acompañante será el
              responsable de la reserva (debe ser mayor de edad).
            </DialogDescription>
          </div>
        </DialogHeader>
        <fieldset className="my-5 space-y-2">
          <legend className="sr-only">Nuevo titular</legend>
          {promoteCandidates.map((candidate) => (
            <label
              key={candidate.id}
              aria-disabled={candidate.isMinor || undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 text-sm transition-colors",
                candidate.isMinor
                  ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                  : newTitularId === candidate.id
                    ? "cursor-pointer border-indigo-500 bg-indigo-50"
                    : "cursor-pointer border-slate-200 hover:bg-slate-50",
              )}
            >
              <input
                type="radio"
                name="new-titular"
                value={candidate.id}
                disabled={candidate.isMinor}
                checked={newTitularId === candidate.id}
                onChange={() => setNewTitularId(candidate.id)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span className="font-semibold text-slate-800">{candidate.fullName}</span>
              {candidate.isMinor && (
                <span className="text-xs text-slate-500">
                  (Menor de edad — no puede ser titular)
                </span>
              )}
            </label>
          ))}
        </fieldset>
        {!hasAdultCandidate && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
          >
            Todos los acompañantes son menores de edad: no hay a quién nombrar titular. Para dar de
            baja a {passengerName}, cancela la reserva completa.
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" disabled={isPromoting} onClick={onClose}>
            Cancelar
          </Button>
          {hasAdultCandidate ? (
            <Button
              type="button"
              disabled={!newTitularId || isPromoting}
              onClick={confirmPromotion}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              {isPromoting ? "Asignando..." : "Asignar titular y continuar"}
            </Button>
          ) : (
            onCancelBookingInstead && (
              <Button
                type="button"
                onClick={onCancelBookingInstead}
                className="bg-rose-600 text-white hover:bg-rose-700"
              >
                Cancelar la reserva completa
              </Button>
            )
          )}
        </div>
      </>
    );
  }

  // Transferir deja todo el dinero en la reserva: retención y devolución quedan en 0 (sin campos).
  const applyPreset = (preset: CancellationResolutionType) => {
    setResolutionType(preset);
    setRetentionAmount(preset === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY ? cap : 0);
    setRefundAmount(preset === CANCELLATION_RESOLUTION_TYPE.REFUND ? cap : 0);
    if (preset === CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING) {
      setRetentionMxn(0);
      setRefundCollected(0);
      setRefundRate(0);
    }
  };
  const showAmounts =
    resolutionType === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY ||
    resolutionType === CANCELLATION_RESOLUTION_TYPE.REFUND;

  const amountsError = hasMoney
    ? getResolutionAmountsError({
        ledger,
        mode,
        retentionAmount,
        refundAmount,
        formatMoney: money,
      })
    : null;
  const usdRetentionError =
    isUSD && retentionAmount > 0 && !(retentionMxn > 0)
      ? "Ingresa el equivalente en pesos de la retención."
      : null;
  const usdRefundError =
    isUSD && refundAmount > 0
      ? !(refundCollected > 0)
        ? "Ingresa los pesos devueltos."
        : !(refundRate > 0) || !hasAtMostDecimals(refundRate, EXCHANGE_RATE_DECIMALS)
          ? `Ingresa el tipo de cambio (máximo ${EXCHANGE_RATE_DECIMALS} decimales).`
          : null
      : null;
  const missingPreset = hasMoney && !resolutionType ? "Elige qué hacer con el dinero." : null;
  const formError = missingPreset ?? amountsError ?? usdRetentionError ?? usdRefundError;

  const preview = previewBookingResolution({
    ledger,
    mode,
    retentionAmount: hasMoney ? retentionAmount : 0,
    refundAmount: hasMoney ? refundAmount : 0,
  });

  const handleConfirm = () => {
    if (formError) {
      setShowErrors(true);
      return;
    }
    onConfirm({
      ...(hasMoney && resolutionType && { resolutionType }),
      ...(hasMoney &&
        retentionAmount > 0 && {
          retentionAmount,
          ...(isUSD && { retentionMxnEquivalent: retentionMxn }),
        }),
      ...(hasMoney &&
        refundAmount > 0 && {
          refund: {
            amount: refundAmount,
            method: refundMethod,
            ...(refundReference.trim() && { referenceInfo: refundReference.trim() }),
            ...(isUSD && { collectedAmount: refundCollected, exchangeRate: refundRate }),
          },
        }),
      ...(reason.trim() && { reason: reason.trim() }),
    });
  };

  const presets = CANCELLATION_RESOLUTION_TYPES.filter(
    // Al cancelar todo no queda reserva a la cual dejarle el saldo.
    (preset) => !(isCancelBooking && preset === CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING),
  );

  return (
    <>
      <DialogHeader className="flex-row items-start gap-3 pr-10">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <UserMinus className="h-5 w-5" />
        </div>
        <div>
          <DialogTitle className="text-lg font-bold text-slate-900">
            {isCancelBooking
              ? "¿Cancelar la reserva completa?"
              : `¿Dar de baja a ${passengerName}?`}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-relaxed text-slate-500 md:text-sm">
            {isCancelBooking
              ? `Todos los pasajeros de ${passengerName} quedan cancelados y sus asientos se liberan.`
              : seatLabel
                ? `Su lugar se descuenta del total y el asiento #${seatLabel} queda libre.`
                : "Su lugar se descuenta del total de la reserva."}
          </DialogDescription>
        </div>
      </DialogHeader>

      {hasMoney ? (
        <div className="mt-5 space-y-4">
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Dinero disponible: <strong className="text-slate-900">{money(available)}</strong>
            {isCancelBooking
              ? " (debe resolverse completo)."
              : ` · máximo para esta baja: ${money(cap)}.`}
          </p>

          <fieldset>
            <legend className="mb-2 text-xs font-bold tracking-wide text-slate-700 uppercase">
              ¿Qué hacemos con el dinero?
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={resolutionType === preset}
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors",
                    resolutionType === preset
                      ? "border-2 border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  {CANCELLATION_RESOLUTION_DICT[preset]}
                </button>
              ))}
            </div>
          </fieldset>

          {resolutionType && (
            <div className="grid gap-3 sm:grid-cols-2">
              {showAmounts && (
                <>
                  <div className="space-y-1">
                    <Label
                      htmlFor="resolution-retention"
                      className="text-xs font-bold text-slate-700"
                    >
                      Retención ({currency})
                    </Label>
                    <NumericInput
                      id="resolution-retention"
                      min={0}
                      step="0.01"
                      value={retentionAmount}
                      onValueChange={setRetentionAmount}
                      placeholder="0.00"
                      className="h-10 text-base sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="resolution-refund" className="text-xs font-bold text-slate-700">
                      Devolución ({currency})
                    </Label>
                    <NumericInput
                      id="resolution-refund"
                      min={0}
                      step="0.01"
                      value={refundAmount}
                      onValueChange={setRefundAmount}
                      placeholder="0.00"
                      className="h-10 text-base sm:text-sm"
                    />
                  </div>

                  {isUSD && retentionAmount > 0 && (
                    <div className="space-y-1 sm:col-span-2">
                      <Label
                        htmlFor="resolution-retention-mxn"
                        className="text-xs font-bold text-slate-700"
                      >
                        Equivalente en pesos de la retención (MXN)
                      </Label>
                      <NumericInput
                        id="resolution-retention-mxn"
                        min={0}
                        step="0.01"
                        value={retentionMxn}
                        onValueChange={setRetentionMxn}
                        placeholder="0.00"
                        className="h-10 text-base sm:text-sm"
                      />
                    </div>
                  )}

                  {refundAmount > 0 && (
                    <>
                      <div className="space-y-1">
                        <Label
                          htmlFor="resolution-refund-method"
                          className="text-xs font-bold text-slate-700"
                        >
                          Método de devolución
                        </Label>
                        <select
                          id="resolution-refund-method"
                          value={refundMethod}
                          onChange={(event) => setRefundMethod(event.target.value as PaymentMethod)}
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-base sm:text-sm"
                        >
                          {PAYMENT_METHODS.map((method) => (
                            <option key={method} value={method}>
                              {PAYMENT_METHOD_LABEL_DICT[method]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="resolution-refund-reference"
                          className="text-xs font-bold text-slate-700"
                        >
                          Referencia (opcional)
                        </Label>
                        <Input
                          id="resolution-refund-reference"
                          value={refundReference}
                          maxLength={500}
                          onChange={(event) => setRefundReference(event.target.value)}
                          className="h-10 text-base sm:text-sm"
                        />
                      </div>
                      {isUSD && (
                        <>
                          <div className="space-y-1">
                            <Label
                              htmlFor="resolution-refund-mxn"
                              className="text-xs font-bold text-slate-700"
                            >
                              Pesos devueltos (MXN)
                            </Label>
                            <NumericInput
                              id="resolution-refund-mxn"
                              min={0}
                              step="0.01"
                              value={refundCollected}
                              onValueChange={setRefundCollected}
                              placeholder="0.00"
                              className="h-10 text-base sm:text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="resolution-refund-rate"
                              className="text-xs font-bold text-slate-700"
                            >
                              Tipo de cambio (MXN/USD)
                            </Label>
                            <NumericInput
                              id="resolution-refund-rate"
                              min={0}
                              step="0.0001"
                              value={refundRate}
                              onValueChange={setRefundRate}
                              placeholder="0.0000"
                              className="h-10 text-base sm:text-sm"
                            />
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="resolution-reason" className="text-xs font-bold text-slate-700">
                  Motivo (opcional)
                </Label>
                <Textarea
                  id="resolution-reason"
                  value={reason}
                  maxLength={300}
                  rows={2}
                  onChange={(event) => setReason(event.target.value)}
                  className="text-base sm:text-sm"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          No hay dinero disponible para retener o devolver: se libera sin cargos.
        </p>
      )}

      <dl
        aria-label="Vista previa"
        className="mt-4 space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 text-sm"
      >
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Total de la reserva</dt>
          <dd className="font-semibold text-slate-800">
            {money(ledger.totalObligation)} → {money(preview.totalObligation)}
          </dd>
        </div>
        {preview.chargesTotal > 0 && (
          <div className="flex justify-between gap-3 text-xs">
            <dt className="text-slate-500">Incluye retención</dt>
            <dd className="font-semibold text-amber-700">{money(preview.chargesTotal)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Pagado neto</dt>
          <dd className="font-semibold text-slate-800">
            {money(ledger.netPaid)} → {money(preview.netPaid)}
          </dd>
        </div>
        <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5">
          <dt className="font-bold text-slate-800">
            {preview.balance > 0
              ? "Saldo pendiente"
              : preview.balance < 0
                ? "Saldo a favor del cliente"
                : "Saldo"}
          </dt>
          <dd
            data-testid="resolution-preview-balance"
            className={cn(
              "font-bold",
              preview.balance > 0
                ? "text-orange-600"
                : preview.balance < 0
                  ? "text-sky-700"
                  : "text-emerald-700",
            )}
          >
            {money(Math.abs(preview.balance))}
          </dd>
        </div>
      </dl>

      {showErrors && formError && (
        <p role="alert" className="mt-3 flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {formError}
        </p>
      )}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onClose}>
          Volver
        </Button>
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={handleConfirm}
          className="bg-rose-600 text-white hover:bg-rose-700"
        >
          {isSubmitting
            ? "Guardando..."
            : isCancelBooking
              ? "Confirmar cancelación"
              : "Confirmar baja"}
        </Button>
      </div>
    </>
  );
}
