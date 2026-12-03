"use client";

import { Ban } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ROW_TOOLTIP_CLASS } from "@/features/tour-dashboard/components/passengers/traveler-row-cells";
import { Button } from "@/components/ui/button";
import type {
  BookingChargeOutput,
  PaymentRecordOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { formatExchangeRate } from "@/features/tour-dashboard/utils/exchange-rate.util";
import { type Currency, CURRENCY, PAYMENT_TYPE } from "@/shared/constants/domain.constants";
import {
  getBookingChargeText,
  PAYMENT_METHOD_DICT,
} from "@/shared/utils/config/status-dictionaries.config";
import { formatCurrency } from "@/shared/utils/currency.util";
import { formatShortDateTime } from "@/shared/utils/tour-date.util";

interface BookingLedgerTimelineProps {
  payments: PaymentRecordOutput[];
  charges: BookingChargeOutput[];
  tourCurrency?: Currency;
  /** Anular abonos y cargos (fuera de Modo Auditoría). */
  canVoid: boolean;
  onVoidPayment: (payment: PaymentRecordOutput) => void;
  onVoidCharge: (charge: BookingChargeOutput) => void;
}

type TimelineEntry =
  | { kind: "payment"; createdAt: string; payment: PaymentRecordOutput }
  | { kind: "charge"; createdAt: string; charge: BookingChargeOutput };

const ENTRY_TONE = {
  PAYMENT: { sign: "+", amount: "text-emerald-700", dot: "bg-emerald-500" },
  REFUND: { sign: "−", amount: "text-sky-700", dot: "bg-sky-500" },
  VOID: { sign: "−", amount: "text-slate-500", dot: "bg-slate-300" },
  CHARGE: { sign: "+", amount: "text-amber-700", dot: "bg-amber-500" },
} as const;

const PAYMENT_CONCEPT = {
  PAYMENT: "Abono",
  REFUND: "Devolución",
  VOID: "Anulación de abono",
} as const;

/**
 * Línea de tiempo del libro de la reserva (Drawer financiero): abonos (+ verde), cargos (+ ámbar),
 * devoluciones (− azul) y anulaciones, en orden cronológico. Un abono con su VOID y un cargo
 * anulado se tachan. Los montos y la anulación los decide la API (`type`, `voidedPaymentId`,
 * `voidedAt`).
 */
export function BookingLedgerTimeline({
  payments,
  charges,
  tourCurrency,
  canVoid,
  onVoidPayment,
  onVoidCharge,
}: BookingLedgerTimelineProps) {
  const voidedPaymentIds = new Set(
    payments
      .filter((payment) => payment.type === PAYMENT_TYPE.VOID && payment.voidedPaymentId)
      .map((payment) => payment.voidedPaymentId),
  );
  const entries: TimelineEntry[] = [
    ...payments.map((payment) => ({
      kind: "payment" as const,
      createdAt: payment.createdAt,
      payment,
    })),
    ...charges.map((charge) => ({ kind: "charge" as const, createdAt: charge.createdAt, charge })),
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (entries.length === 0) {
    return <p className="py-3 text-center text-xs text-slate-400">Aún no hay movimientos.</p>;
  }

  return (
    <TooltipProvider delayDuration={150}>
      <ol aria-label="Movimientos de la reserva" className="space-y-2">
        {entries.map((entry) => {
          if (entry.kind === "charge") {
            const { charge } = entry;
            const isVoided = Boolean(charge.voidedAt);
            const tone = ENTRY_TONE.CHARGE;
            return (
              <li
                key={`charge-${charge.id}`}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-sm ${
                  isVoided ? "bg-slate-50 opacity-60" : "border-amber-200 bg-amber-50/40"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} aria-hidden />
                    <p className={`font-semibold text-slate-800 ${isVoided ? "line-through" : ""}`}>
                      {getBookingChargeText(charge.type)}
                    </p>
                    {isVoided && <VoidedTag />}
                  </div>
                  {charge.passengerName && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      Pasajero: {charge.passengerName}
                    </p>
                  )}
                  {charge.reason?.trim() && (
                    <p className="mt-0.5 text-xs break-words text-slate-500">
                      {charge.reason.trim()}
                    </p>
                  )}
                  {charge.mxnEquivalent ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Equivalente:{" "}
                      {formatCurrency(charge.mxnEquivalent, { currency: CURRENCY.MXN })}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatShortDateTime(charge.createdAt)}
                    {charge.createdBy ? ` • ${charge.createdBy}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-bold whitespace-nowrap ${tone.amount} ${isVoided ? "line-through" : ""}`}
                  >
                    {tone.sign}
                    {formatCurrency(charge.amount, { currency: tourCurrency })}
                  </span>
                  {!isVoided && canVoid && (
                    <Button
                      aria-label="Anular cargo"
                      title="Anular cargo"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg border border-slate-200/80 bg-white text-slate-400 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700"
                      onClick={() => onVoidCharge(charge)}
                    >
                      <Ban className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </li>
            );
          }

          const { payment } = entry;
          const isVoidEntry = payment.type === PAYMENT_TYPE.VOID;
          const isVoided = voidedPaymentIds.has(payment.id);
          const isStruck = isVoided || isVoidEntry;
          const tone = ENTRY_TONE[payment.type];
          const reference = payment.referenceInfo?.trim();
          return (
            <li
              key={`payment-${payment.id}`}
              className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-sm ${
                isStruck ? "bg-slate-50 opacity-60" : "bg-white"
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} aria-hidden />
                  <p className={`font-semibold text-slate-800 ${isStruck ? "line-through" : ""}`}>
                    {PAYMENT_CONCEPT[payment.type]}
                  </p>
                  {isVoided && <VoidedTag />}
                </div>
                {payment.amountMXN && tourCurrency === CURRENCY.USD && !isStruck ? (
                  <p className="mt-0.5 text-xs text-slate-600">
                    Equivalente:{" "}
                    {formatCurrency(Math.abs(payment.amountMXN), { currency: CURRENCY.MXN })}
                    {payment.exchangeRate
                      ? ` • TC ${formatExchangeRate(payment.exchangeRate)} MXN/USD`
                      : ""}
                  </p>
                ) : null}
                {reference && (
                  <p className="mt-0.5 text-xs break-words text-slate-500">
                    {isVoidEntry ? reference : `Ref.: ${reference}`}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-slate-500">
                  {PAYMENT_METHOD_DICT[payment.method] || payment.method} •{" "}
                  {formatShortDateTime(payment.createdAt)}
                  {payment.registeredBy ? ` • ${payment.registeredBy}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`font-bold whitespace-nowrap ${tone.amount} ${isStruck ? "line-through" : ""}`}
                >
                  {tone.sign}
                  {formatCurrency(Math.abs(payment.amount), { currency: tourCurrency })}
                </span>
                {!isVoided && canVoid && payment.type === PAYMENT_TYPE.PAYMENT && (
                  // Anular deja un contra-asiento (no borra): ícono «Ban», no papelera.
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        aria-label="Anular abono"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-lg border border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => onVoidPayment(payment)}
                      >
                        <Ban className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className={ROW_TOOLTIP_CLASS}>
                      Anular abono
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </TooltipProvider>
  );
}

function VoidedTag() {
  return (
    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
      Anulado
    </span>
  );
}
