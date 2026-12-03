"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Crown,
  Info,
  type LucideIcon,
  ShieldAlert,
  Undo2,
  UserMinus,
  X,
} from "lucide-react";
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
import { PAYMENT_METHOD_LABEL_DICT } from "@/shared/utils/config/status-dictionaries.config";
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
        className="flex max-h-[90vh] w-[calc(100vw-24px)] flex-col gap-0 overflow-hidden rounded-3xl border border-slate-100 bg-white p-0 shadow-2xl sm:max-w-xl"
      >
        <button
          type="button"
          aria-label="Cerrar"
          disabled={isBusy}
          onClick={onClose}
          className="absolute top-3 right-3 z-10 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 sm:top-5 sm:right-5"
        >
          <X className="h-4 w-4" />
        </button>
        {/* Componente interno: Radix lo desmonta al cerrar y cada apertura parte de cero.
            Tres zonas: encabezado y pie fijos, cuerpo con scroll (los botones siempre visibles). */}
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

  const ledger = resolveGroupLedger(titular);
  const available = getResolutionAvailable(ledger);
  const cap = getResolutionCap(ledger, mode);
  const hasMoney = available > 0;

  const [newTitularId, setNewTitularId] = useState<string | null>(null);
  const [isPromoted, setIsPromoted] = useState(false);
  // En la baja, dejar el saldo en la reserva es el valor seguro por defecto (no mueve caja).
  // Al cancelar todo no hay reserva que lo reciba: el operador debe elegir.
  const [resolutionType, setResolutionType] = useState<CancellationResolutionType | null>(() =>
    hasMoney && !isCancelBooking ? CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING : null,
  );
  const [hoveredPreset, setHoveredPreset] = useState<CancellationResolutionType | null>(null);
  const [retentionAmount, setRetentionAmount] = useState(0);
  const [refundAmount, setRefundAmount] = useState(0);
  const [retentionMxn, setRetentionMxn] = useState(0);
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>(PAYMENT_METHOD.TRANSFER);
  const [refundReference, setRefundReference] = useState("");
  const [refundCollected, setRefundCollected] = useState(0);
  const [refundRate, setRefundRate] = useState(0);
  const [reason, setReason] = useState("");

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
        <DialogHeader className="shrink-0 flex-row items-start gap-3 px-4 pt-4 pr-12 pb-3 sm:px-7 sm:pt-6 sm:pr-14">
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
        <div className="flex-1 overflow-y-auto px-4 py-1 sm:px-7">
          <fieldset className="my-3 space-y-2">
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
              className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
            >
              Todos los acompañantes son menores de edad: no hay a quién nombrar titular. Para dar
              de baja a {passengerName}, cancela la reserva completa.
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 bg-white px-4 py-3 sm:flex-row sm:justify-end sm:px-7 sm:py-4">
          <Button
            type="button"
            variant="ghost"
            disabled={isPromoting}
            onClick={onClose}
            className="h-11 w-full sm:h-10 sm:w-auto"
          >
            Cancelar
          </Button>
          {hasAdultCandidate ? (
            <Button
              type="button"
              disabled={!newTitularId || isPromoting}
              onClick={confirmPromotion}
              className="h-11 w-full bg-indigo-600 text-white hover:bg-indigo-700 sm:h-10 sm:w-auto"
            >
              {isPromoting ? "Asignando..." : "Asignar titular y continuar"}
            </Button>
          ) : (
            onCancelBookingInstead && (
              <Button
                type="button"
                onClick={onCancelBookingInstead}
                className="h-11 w-full bg-rose-600 text-white hover:bg-rose-700 sm:h-10 sm:w-auto"
              >
                Cancelar la reserva completa
              </Button>
            )
          )}
        </div>
      </>
    );
  }

  // Quien sigue en la reserva y recibe el saldo que no se retiene ni se devuelve.
  const promotedName = isPromoted
    ? promoteCandidates.find((candidate) => candidate.id === newTitularId)?.fullName
    : undefined;
  const titularName = promotedName ?? titular?.fullName ?? "el titular";

  // Transferir deja todo el dinero en la reserva: retención y devolución quedan en 0 (sin campos).
  const getPresetAmounts = (preset: CancellationResolutionType) => ({
    retention: preset === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY ? cap : 0,
    refund: preset === CANCELLATION_RESOLUTION_TYPE.REFUND ? cap : 0,
  });
  const applyPreset = (preset: CancellationResolutionType) => {
    const amounts = getPresetAmounts(preset);
    setResolutionType(preset);
    setRetentionAmount(amounts.retention);
    setRefundAmount(amounts.refund);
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
  const missingPreset = hasMoney && !resolutionType;
  const formError = missingPreset
    ? MISSING_PRESET_HINT
    : (amountsError ?? usdRetentionError ?? usdRefundError);

  const preview = previewBookingResolution({
    ledger,
    mode,
    retentionAmount: hasMoney ? retentionAmount : 0,
    refundAmount: hasMoney ? refundAmount : 0,
  });

  const handleConfirm = () => {
    if (formError) return;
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

  // El panel explica la opción enfocada o señalada; si no es la elegida, con los montos que aplicaría.
  const explainedPreset = hoveredPreset ?? resolutionType;
  const explainedAmounts =
    explainedPreset && explainedPreset !== resolutionType
      ? getPresetAmounts(explainedPreset)
      : { retention: retentionAmount, refund: refundAmount };

  const seatNumber = seatLabel?.replace(/^#/, "");
  const description = isCancelBooking
    ? `Se cancelan todos los viajeros del grupo de ${passengerName} y se liberan sus lugares y asientos en el croquis del vehículo.`
    : seatNumber
      ? `Su lugar se descuenta del total de la reserva y el asiento #${seatNumber} queda libre en el croquis del vehículo.`
      : "Su lugar se descuenta del total de la reserva.";

  const inputClass = "h-11 text-base sm:h-10 sm:text-sm";

  return (
    <>
      <DialogHeader className="shrink-0 flex-row items-start gap-3 px-4 pt-4 pr-12 pb-3 sm:px-7 sm:pt-6 sm:pr-14">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <UserMinus className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <DialogTitle className="text-lg font-bold text-slate-900">
            {isCancelBooking
              ? "¿Cancelar la reserva completa?"
              : `¿Dar de baja a ${passengerName}?`}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-relaxed text-slate-500 md:text-sm">
            {description}
          </DialogDescription>
        </div>
      </DialogHeader>

      <div className="flex-1 overflow-y-auto px-4 py-1 sm:px-7">
        {hasMoney ? (
          <div className="mt-3.5 space-y-3">
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              Dinero disponible en la reserva: <Money value={available} money={money} strong />
              {isCancelBooking ? (
                " (debe repartirse por completo entre retención y devolución)."
              ) : cap < available ? (
                <>
                  {" · Tope máximo para esta baja: "}
                  <Money value={cap} money={money} strong />.
                </>
              ) : (
                " (tope máximo para esta baja)."
              )}
            </p>

            <fieldset>
              <legend className="mb-2 text-xs font-bold tracking-wide text-slate-700 uppercase">
                ¿Qué hacemos con el dinero?
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
                {presets.map((preset) => {
                  const { title, subtitle, Icon } = PRESET_COPY[preset];
                  const isSelected = resolutionType === preset;
                  const isDefault =
                    !isCancelBooking && preset === CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => applyPreset(preset)}
                      onMouseEnter={() => setHoveredPreset(preset)}
                      onMouseLeave={() => setHoveredPreset(null)}
                      onFocus={() => setHoveredPreset(preset)}
                      onBlur={() => setHoveredPreset(null)}
                      className={cn(
                        "flex min-h-[56px] items-start gap-2 rounded-xl border px-3 py-2 text-left transition-colors",
                        isSelected
                          ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600"
                          : "border-slate-200 bg-white hover:bg-slate-50",
                      )}
                    >
                      <Icon
                        aria-hidden
                        className={cn(
                          "mt-0.5 h-4 w-4 shrink-0",
                          isSelected ? "text-indigo-600" : "text-slate-400",
                        )}
                      />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block text-xs font-semibold",
                            isSelected ? "text-indigo-700" : "text-slate-700",
                          )}
                        >
                          {title}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                          {subtitle}
                        </span>
                        {isDefault && (
                          <span className="mt-1 inline-block rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Por defecto
                          </span>
                        )}
                      </span>
                      {/* En celular las tarjetas se apilan: el círculo deja claro que son excluyentes. */}
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 ml-auto flex h-4 w-4 shrink-0 items-center justify-center rounded-full border sm:hidden",
                          isSelected ? "border-indigo-600" : "border-slate-300",
                        )}
                      >
                        {isSelected && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div
              data-testid="resolution-explanation"
              aria-live="polite"
              className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-relaxed text-slate-700"
            >
              <ResolutionExplanation
                preset={explainedPreset}
                isCancelBooking={isCancelBooking}
                available={available}
                cap={cap}
                retentionAmount={explainedAmounts.retention}
                refundAmount={explainedAmounts.refund}
                titularName={titularName}
                money={money}
              />
            </div>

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
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="resolution-refund"
                        className="text-xs font-bold text-slate-700"
                      >
                        Devolución ({currency})
                      </Label>
                      <NumericInput
                        id="resolution-refund"
                        min={0}
                        step="0.01"
                        value={refundAmount}
                        onValueChange={setRefundAmount}
                        placeholder="0.00"
                        aria-describedby="resolution-refund-help"
                        className={inputClass}
                      />
                      <p id="resolution-refund-help" className="text-[11px] text-slate-500">
                        Déjalo en {money(0)} si no regresarás dinero al cliente.
                      </p>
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
                          className={inputClass}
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
                            onChange={(event) =>
                              setRefundMethod(event.target.value as PaymentMethod)
                            }
                            className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-base sm:h-10 sm:text-sm"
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
                            className={inputClass}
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
                                className={inputClass}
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
                                className={inputClass}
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
                    Nota o motivo interno (opcional)
                  </Label>
                  <Textarea
                    id="resolution-reason"
                    value={reason}
                    maxLength={300}
                    rows={1}
                    placeholder="Ej. Canceló por enfermedad o cambio de planes (solo texto informativo)"
                    onChange={(event) => setReason(event.target.value)}
                    className="min-h-[42px] text-base sm:text-sm"
                  />
                  {resolutionType === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY && (
                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                      <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        El motivo es solo una nota informativa para el historial. Si vas a regresar
                        dinero al cliente, ingrésalo en el campo Devolución ({currency}) de arriba
                        para que se descuente de caja.
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Esta reserva no tiene pagos disponibles para retener o devolver: el lugar se libera sin
            cargos.
          </p>
        )}

        <dl
          aria-label="Vista previa"
          className="mt-3 mb-3 space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 text-sm"
        >
          <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Así quedará la cuenta de la reserva
          </p>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
            <dt className="text-slate-500">Total de la reserva</dt>
            <dd className="font-semibold text-slate-800">
              <Money value={ledger.totalObligation} money={money} /> →{" "}
              <Money value={preview.totalObligation} money={money} />
            </dd>
          </div>
          {preview.chargesTotal > 0 && (
            <div className="flex justify-between gap-3 text-xs">
              <dt className="text-slate-500">Incluye retención</dt>
              <dd className="font-semibold text-amber-700">
                <Money value={preview.chargesTotal} money={money} />
              </dd>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
            <dt className="text-slate-500">Pagado neto</dt>
            <dd className="font-semibold text-slate-800">
              <Money value={ledger.netPaid} money={money} /> →{" "}
              <Money value={preview.netPaid} money={money} />
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-t border-slate-200 pt-1.5">
            <dt className="font-bold text-slate-800">
              {preview.balance > 0
                ? "Saldo pendiente por cobrar"
                : preview.balance < 0
                  ? "Saldo a favor por devolver"
                  : "Saldo (Reserva liquidada)"}
            </dt>
            <dd
              data-testid="resolution-preview-balance"
              className={cn(
                "font-bold whitespace-nowrap tabular-nums",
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
      </div>

      <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-7 sm:py-4">
        {formError &&
          (missingPreset ? (
            <p className="mb-2.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Info aria-hidden className="h-4 w-4 shrink-0" />
              {formError}
            </p>
          ) : (
            <p
              role="alert"
              className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
            >
              <AlertCircle aria-hidden className="h-4 w-4 shrink-0" />
              {formError}
            </p>
          ))}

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
            disabled={isSubmitting || Boolean(formError)}
            onClick={handleConfirm}
            className="h-11 w-full bg-rose-600 text-white hover:bg-rose-700 sm:h-10 sm:w-auto"
          >
            {isSubmitting
              ? "Guardando..."
              : isCancelBooking
                ? "Confirmar cancelación"
                : "Confirmar baja"}
          </Button>
        </div>
      </div>
    </>
  );
}

const MISSING_PRESET_HINT =
  "Elige si retienes el dinero como penalización o lo devuelves al cliente.";

/** Textos de las tarjetas: propios del modal (el diccionario global no lleva subtítulos ni íconos). */
const PRESET_COPY: Record<
  CancellationResolutionType,
  { title: string; subtitle: string; Icon: LucideIcon }
> = {
  [CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING]: {
    title: "Dejar saldo en la reserva",
    subtitle: "Cubre a quienes sí viajan",
    Icon: ArrowLeftRight,
  },
  [CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY]: {
    title: "Retener como penalización",
    subtitle: "La agencia conserva todo o parte",
    Icon: ShieldAlert,
  },
  [CANCELLATION_RESOLUTION_TYPE.REFUND]: {
    title: "Devolver al cliente",
    subtitle: "Regresar dinero por transferencia o efectivo",
    Icon: Undo2,
  },
};

/** Cifra monetaria que no se parte en dos líneas. */
function Money({
  value,
  money,
  strong = false,
}: {
  value: number;
  money: (value: number) => string;
  strong?: boolean;
}) {
  return (
    <span
      className={cn("whitespace-nowrap tabular-nums", strong && "font-semibold text-slate-900")}
    >
      {money(value)}
    </span>
  );
}

/** Qué pasa con el dinero según la opción, con nombres y montos reales. */
function ResolutionExplanation({
  preset,
  isCancelBooking,
  available,
  cap,
  retentionAmount,
  refundAmount,
  titularName,
  money,
}: {
  preset: CancellationResolutionType | null;
  isCancelBooking: boolean;
  available: number;
  cap: number;
  retentionAmount: number;
  refundAmount: number;
  titularName: string;
  money: (value: number) => string;
}) {
  const m = (value: number) => <Money value={value} money={money} strong />;
  const surplus = Math.max(0, Math.round((available - retentionAmount - refundAmount) * 100) / 100);

  if (!preset) {
    return (
      <p>
        Elige si los {m(available)} disponibles se retienen como penalización, se devuelven al
        cliente o se reparten entre ambas opciones.
      </p>
    );
  }

  if (preset === CANCELLATION_RESOLUTION_TYPE.TRANSFER_TO_BOOKING) {
    return (
      <p>
        No se cobra penalización ni se regresa dinero: los {m(available)} disponibles se quedan en
        la reserva y cubren el lugar de <strong>{titularName}</strong>. Si prefieres retener o
        devolver, elige otra opción antes de confirmar.
      </p>
    );
  }

  // Reparto completo: todo lo disponible se retiene y/o se devuelve.
  if (surplus === 0) {
    const leftover = isCancelBooking ? null : (
      <>
        ; no queda saldo sobrante para abonar al lugar de <strong>{titularName}</strong>
      </>
    );
    if (retentionAmount > 0 && refundAmount > 0) {
      return isCancelBooking ? (
        <p>
          Se repartió el 100 % del dinero disponible ({m(available)}): la agencia retiene{" "}
          {m(retentionAmount)} y se devuelven {m(refundAmount)} al cliente.
        </p>
      ) : (
        <p>
          Reparto completo: la agencia retiene {m(retentionAmount)} y se devuelven {m(refundAmount)}{" "}
          al cliente{leftover}.
        </p>
      );
    }
    if (refundAmount === 0) {
      return isCancelBooking ? (
        <p>
          La agencia retiene el total disponible ({m(available)}) como penalización por cancelación.
        </p>
      ) : (
        <p>
          La agencia retiene el total disponible ({m(available)}){leftover}.
        </p>
      );
    }
    return (
      <p>
        Se devolverá el total disponible ({m(available)}) al cliente (indica el método de entrega)
        {leftover}.
      </p>
    );
  }

  // Al cancelar todo no hay a quién abonar el sobrante: falta repartirlo.
  if (isCancelBooking) {
    return (
      <p>
        {preset === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY
          ? "La agencia conserva la penalización."
          : "El monto en Devolución se registra como salida de caja para regresarlo al cliente (indica el método de entrega)."}{" "}
        Aún faltan {m(surplus)} por repartir entre retención y devolución.
      </p>
    );
  }

  if (preset === CANCELLATION_RESOLUTION_TYPE.RETAIN_PENALTY) {
    return (
      <p>
        La agencia conserva la penalización (hasta {m(cap)}).{" "}
        {refundAmount > 0 ? (
          <>
            Reparto: retención {m(retentionAmount)}, devolución {m(refundAmount)} y {m(surplus)}{" "}
            abonados al lugar de <strong>{titularName}</strong>.
          </>
        ) : (
          <>
            La agencia retiene {m(retentionAmount)} y los {m(surplus)} restantes se quedan abonados
            automáticamente al lugar de <strong>{titularName}</strong>.
          </>
        )}
      </p>
    );
  }

  return (
    <p>
      El monto en Devolución se registra como salida de caja para regresarlo al cliente (indica el
      método de entrega). El resto ({m(surplus)}) se queda en la reserva y cubre al grupo de{" "}
      <strong>{titularName}</strong>.
    </p>
  );
}
