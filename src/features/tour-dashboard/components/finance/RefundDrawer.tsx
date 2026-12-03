"use client";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { RotateCcw, User, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RefundRowOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { type Currency, PAYMENT_TYPE, type PaymentType } from "@/shared/constants/domain.constants";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/shared/utils/currency.util";
import { formatShortDateTime } from "@/shared/utils/tour-date.util";
import { PAYMENT_METHOD_DICT } from "@/shared/utils/config/status-dictionaries.config";
import { usePaymentModal } from "@/features/tour-dashboard/components/finance/PaymentModalProvider";
import { REFUND_STATUS } from "@/shared/constants/domain.constants";
import { formatPhoneForDisplay } from "@/shared/utils/phone.util";

interface RefundDrawerProps {
  currency: Currency;
  refund: RefundRowOutput | null;
  canRegisterRefunds: boolean;
  onClose: () => void;
}

/** Etiqueta de cada movimiento del historial: que un abono no se confunda con una devolución. */
const MOVEMENT_KIND: Record<
  PaymentType,
  { label: string; className: string; amountClassName: string }
> = {
  PAYMENT: {
    label: "Abono",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    amountClassName: "text-emerald-700",
  },
  REFUND: {
    label: "Devolución",
    className: "border-rose-200 bg-rose-50 text-rose-700",
    amountClassName: "text-rose-600",
  },
  VOID: {
    label: "Anulación",
    className: "border-slate-200 bg-slate-50 text-slate-600",
    amountClassName: "text-slate-500",
  },
};

/**
 * Drawer financiero en modo "Egreso / Reembolso" (decisión del PM, 2026-11-14): para una reserva
 * cancelada solo permite registrar devoluciones (montos que salen), no abonos ni anulaciones.
 */
export function RefundDrawer({ currency, refund, canRegisterRefunds, onClose }: RefundDrawerProps) {
  // «Registrar devolución» usa el modal compartido del Centro de Control (`PaymentModalProvider`).
  const paymentModal = usePaymentModal();

  if (!refund) return null;

  const hasPendingRefund = refund.refundableAmount > 0;
  const hasRetention = refund.retainedAmount > 0;
  // Fila equilibrada bajo la tarjeta principal: 2 o 3 columnas, nunca una tarjeta huérfana.
  const breakdown = [
    { label: "Abonado", value: refund.paidAmount, tone: "text-slate-900" },
    ...(hasRetention
      ? [{ label: "Retenido", value: refund.retainedAmount, tone: "text-slate-900" }]
      : []),
    { label: "Devuelto", value: refund.refundedAmount, tone: "text-emerald-700" },
  ];

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side="right"
          showCloseButton={false}
          aria-describedby={undefined}
          className="gap-0 bg-white p-0 shadow-2xl data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          <div className="flex shrink-0 items-center justify-between border-b p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <SheetTitle className="text-lg font-bold text-slate-900">
                  {refund.fullName}
                </SheetTitle>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Reserva cancelada · {formatPhoneForDisplay(refund.whatsapp)}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar">
              <X className="h-5 w-5" />
            </Button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            <section className="space-y-3">
              <h3 className="text-sm font-bold tracking-wider text-slate-400 uppercase">
                Devolución
              </h3>
              <dl className="space-y-3 tabular-nums">
                <div
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border p-4",
                    hasPendingRefund
                      ? "border-rose-200 bg-rose-50"
                      : "border-emerald-200 bg-emerald-50",
                  )}
                >
                  <dt
                    className={cn(
                      "text-sm font-semibold",
                      hasPendingRefund ? "text-rose-800" : "text-emerald-800",
                    )}
                  >
                    Saldo por devolver
                  </dt>
                  <dd
                    className={cn(
                      "text-2xl font-bold",
                      hasPendingRefund ? "text-rose-700" : "text-emerald-700",
                    )}
                  >
                    {formatCurrency(refund.refundableAmount, { currency })}
                  </dd>
                </div>
                <div className={cn("grid gap-2", hasRetention ? "grid-cols-3" : "grid-cols-2")}>
                  {breakdown.map((item) => (
                    <div key={item.label} className="min-w-0 rounded-lg border bg-slate-50 p-2.5">
                      <dt className="text-xs font-semibold text-slate-500">{item.label}</dt>
                      <dd className={cn("truncate text-sm font-bold", item.tone)}>
                        {formatCurrency(item.value, { currency })}
                      </dd>
                    </div>
                  ))}
                </div>
              </dl>

              {canRegisterRefunds && refund.refundableAmount > 0 && paymentModal && (
                <Button
                  className="h-12 min-h-[44px] w-full bg-rose-600 text-base font-bold text-white hover:bg-rose-700"
                  onClick={() =>
                    paymentModal.openPayment({
                      bookingId: refund.bookingId,
                      holderName: refund.fullName,
                      balance: refund.refundableAmount,
                      mode: PAYMENT_TYPE.REFUND,
                    })
                  }
                >
                  <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Registrar devolución
                </Button>
              )}
              {!hasPendingRefund &&
                (refund.refundStatus === REFUND_STATUS.COMPLETED ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                    Reembolso completo: ya se devolvió todo el saldo disponible de esta reserva.
                  </p>
                ) : (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                    No hay saldo por devolver: lo abonado corresponde a retenciones por bajas
                    anteriores.
                  </p>
                ))}
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-4">
              <h4 className="text-xs font-semibold text-slate-500 uppercase">
                Historial de movimientos
              </h4>
              {refund.payments.map((payment) => {
                const kind = MOVEMENT_KIND[payment.type];
                return (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-white p-3 text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          kind.className,
                        )}
                      >
                        {kind.label}
                      </span>
                      <p className="text-xs text-slate-500">
                        {PAYMENT_METHOD_DICT[payment.method] || payment.method} •{" "}
                        {formatShortDateTime(payment.createdAt)}
                      </p>
                      {payment.referenceInfo && (
                        <p className="text-xs text-slate-400">{payment.referenceInfo}</p>
                      )}
                    </div>
                    <p className={cn("shrink-0 font-semibold tabular-nums", kind.amountClassName)}>
                      {payment.amount < 0 ? "−" : "+"}
                      {formatCurrency(Math.abs(payment.amount), { currency })}
                    </p>
                  </div>
                );
              })}
            </section>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
