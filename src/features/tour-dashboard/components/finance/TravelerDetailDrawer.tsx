"use client";

import { useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { X, User, AlertTriangle, RotateCcw, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useCancelFullBooking,
  useVoidCharge,
} from "@/features/tour-dashboard/hooks/useBookingActions";
import { RegisterPaymentModal } from "@/features/tour-dashboard/components/finance/RegisterPaymentModal";
import { useVoidPayment } from "@/features/tour-dashboard/hooks/usePayments";
import type {
  BookingChargeOutput,
  TitularRowOutput,
  CompanionOutput,
  PaymentRecordOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { formatCurrency } from "@/shared/utils/currency.util";
import { VoidPaymentModal } from "@/features/tour-dashboard/components/finance/VoidPaymentModal";
import { VoidChargeModal } from "@/features/tour-dashboard/components/finance/VoidChargeModal";
import { BookingLedgerTimeline } from "@/features/tour-dashboard/components/finance/BookingLedgerTimeline";
import { BookingResolutionDialog } from "@/features/tour-dashboard/components/passengers/BookingResolutionDialog";
import { RESOLUTION_MODE } from "@/features/tour-dashboard/utils/booking-resolution.util";
import {
  type Currency,
  PASSENGER_ROLE,
  type PaymentMethod,
  BOOKING_STATUS,
  CURRENCY,
  DEFAULT_CURRENCY,
  PAYMENT_TYPE,
} from "@/shared/constants/domain.constants";
import { formatPhoneForDisplay } from "@/shared/utils/phone.util";
import {
  getPaymentBlockReason,
  PAYMENT_BLOCK_MESSAGE,
  PAYMENT_BLOCK_REASON,
} from "@/features/tour-dashboard/utils/payment-access.util";

interface TravelerDetailDrawerProps {
  tourId: string;
  tourCurrency?: Currency;
  traveler: TitularRowOutput | CompanionOutput | null;
  isOpen: boolean;
  isAuditMode?: boolean;
  /**
   * Correcciones de dinero (anular abonos o cargos y registrar devoluciones) aunque el drawer esté
   * en solo lectura (por defecto, solo fuera de Modo Auditoría). Una reserva cancelada por el
   * cliente se abre en solo lectura con estas correcciones habilitadas (corte de caja).
   */
  canVoidPayments?: boolean;
  /** La cuenta puede escribir (fuera de Modo Solo Lectura por suscripción). */
  canWrite?: boolean;
  /** Tour FINALIZADO o CANCELADO: el estado de cuenta es de solo consulta. */
  isTourClosed?: boolean;
  onClose: () => void;
}

export function TravelerDetailDrawer({
  tourId,
  traveler,
  isOpen,
  isAuditMode,
  canVoidPayments = !isAuditMode,
  canWrite = true,
  isTourClosed = false,
  tourCurrency,
  onClose,
}: TravelerDetailDrawerProps) {
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openRefundModal, setOpenRefundModal] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const { mutate: voidPayment, isPending: isVoiding } = useVoidPayment(tourId);
  const { mutate: voidCharge, isPending: isVoidingCharge } = useVoidCharge(tourId);
  const { mutate: cancelFullBooking, isPending: isCancelling } = useCancelFullBooking();

  const [paymentToVoid, setPaymentToVoid] = useState<PaymentRecordOutput | null>(null);
  const [chargeToVoid, setChargeToVoid] = useState<BookingChargeOutput | null>(null);
  const [correctionData, setCorrectionData] = useState<{
    amount: number;
    method: PaymentMethod;
  } | null>(null);

  if (!isOpen || !traveler) return null;
  const currency = tourCurrency ?? DEFAULT_CURRENCY;
  const money = (value: number) => formatCurrency(value, { currency });
  const isUSD = currency === CURRENCY.USD;
  const titular =
    traveler.role === PASSENGER_ROLE.TITULAR && "payments" in traveler ? traveler : null;
  const isTitular = titular !== null;
  const isCancelledBooking = titular?.bookingStatus === BOOKING_STATUS.CANCELLED;

  // Libro contable de la reserva (lo calcula la API). Sin `ledger` (respuesta anterior) se usan los
  // totales del titular.
  const ledger = titular?.ledger;
  const titularSurplus = titular?.refundableSurplus ?? 0;
  const totalObligation =
    ledger?.totalObligation ??
    (titular ? titular.paidAmount + titular.balance - titularSurplus : 0);
  const netPaid = ledger?.netPaid ?? titular?.paidAmount ?? 0;
  const ledgerBalance = ledger?.balance ?? (titular ? titular.balance - titularSurplus : 0);
  const chargesTotal = ledger?.chargesTotal ?? titular?.retainedPenaltyTotal ?? 0;

  // Abonos nuevos: solo con la cuenta operando, el tour abierto y la reserva vigente (la API
  // respondería 402 o 409). Un Drawer en Modo Auditoría de una reserva activa = tour cerrado.
  const paymentBlock = getPaymentBlockReason({
    canWrite,
    isTourClosed: isTourClosed || (Boolean(isAuditMode) && !isCancelledBooking),
    isBookingCancelled: isCancelledBooking,
  });
  const hasPendingBalance = (titular?.balance ?? 0) > 0;
  const canRegisterPayment = titular !== null && !paymentBlock && hasPendingBalance;
  // Aviso de solo consulta: reserva vigente con saldo, pero el tour cerró o la cuenta no escribe.
  const readOnlyNotice =
    hasPendingBalance && paymentBlock && paymentBlock !== PAYMENT_BLOCK_REASON.BOOKING_CANCELLED
      ? PAYMENT_BLOCK_MESSAGE[paymentBlock]
      : null;
  const canRefund = canVoidPayments && canWrite;
  const canCancelBooking = !isAuditMode && canWrite && isTitular && !isCancelledBooking;

  const handleVoidOnly = (): void => {
    if (!paymentToVoid) return;
    voidPayment(
      {
        bookingId: traveler.bookingId,
        paymentId: paymentToVoid.id,
        data: { reason: "Anulación directa" },
      },
      { onSuccess: () => setPaymentToVoid(null) },
    );
  };

  const handleVoidAndCorrect = (): void => {
    if (!paymentToVoid) return;
    voidPayment(
      {
        bookingId: traveler.bookingId,
        paymentId: paymentToVoid.id,
        data: { reason: "Anulación para corrección" },
      },
      {
        onSuccess: () => {
          setCorrectionData({ amount: paymentToVoid.amount, method: paymentToVoid.method });
          setPaymentToVoid(null);
          setOpenPaymentModal(true);
        },
      },
    );
  };

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side="right"
          showCloseButton={false}
          aria-describedby={undefined}
          className="gap-0 bg-white p-0 shadow-2xl data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          {/* 1. CABECERA */}
          <div className="flex shrink-0 items-center justify-between border-b p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <SheetTitle className="text-lg font-bold text-slate-900">
                  {traveler.fullName}
                </SheetTitle>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {isTitular ? "Titular de Reserva" : "Acompañante"}
                </p>
              </div>
            </div>
            <Button aria-label="Cerrar" variant="ghost" size="icon" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* ÁREA DE SCROLL PRINCIPAL */}
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            {/* LOGÍSTICA Y CONTACTO */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold tracking-wider text-slate-400 uppercase">
                Logística y Contacto
              </h3>
              <div className="space-y-1 rounded-xl border bg-slate-50 p-4 text-sm">
                <p className="text-slate-600">
                  WhatsApp:{" "}
                  <span className="font-semibold text-slate-900">
                    {formatPhoneForDisplay(traveler.whatsapp)}
                  </span>
                </p>
              </div>
            </section>

            {/* ESTADO DE CUENTA (solo titular): libro contable de la reserva */}
            {titular && (
              <section className="space-y-4 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold tracking-wider text-slate-400 uppercase">
                    Estado de Cuenta
                  </h3>
                  {isUSD && (
                    <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      Cotizado en USD
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-3 gap-2" aria-label="Resumen de la reserva">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <dt className="text-[11px] font-semibold text-slate-500">Total reserva</dt>
                    <dd className="text-base font-bold text-slate-900">{money(totalObligation)}</dd>
                    {ledger && (
                      <dd className="text-[10px] leading-tight text-slate-500">
                        {chargesTotal > 0
                          ? `${money(ledger.baseActive)} lugares + ${money(chargesTotal)} retención`
                          : `${ledger.seats} × ${money(ledger.unitPrice)}`}
                      </dd>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <dt className="text-[11px] font-semibold text-slate-500">Pagado neto</dt>
                    <dd className="text-base font-bold text-emerald-700">{money(netPaid)}</dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <dt className="text-[11px] font-semibold text-slate-500">
                      {ledgerBalance < 0 ? "Saldo a favor" : "Saldo pendiente"}
                    </dt>
                    <dd
                      className={`text-base font-bold ${
                        ledgerBalance > 0
                          ? "text-orange-600"
                          : ledgerBalance < 0
                            ? "text-sky-700"
                            : "text-slate-700"
                      }`}
                    >
                      {money(Math.abs(ledgerBalance))}
                    </dd>
                  </div>
                </dl>

                {/* Saldo a favor: se devuelve con un reembolso (activa o cancelada por el cliente). */}
                {titularSurplus > 0 && (
                  <div
                    role="note"
                    className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4"
                  >
                    <div>
                      <p className="text-xs font-semibold text-sky-800 uppercase">
                        A devolver al titular
                      </p>
                      <p className="text-2xl font-bold text-sky-900">{money(titularSurplus)}</p>
                      <p className="text-xs text-sky-800">
                        Lo pagado supera el total de la reserva.
                      </p>
                    </div>
                    {canRefund && (
                      <Button
                        className="h-11 w-full bg-sky-700 font-bold text-white hover:bg-sky-800"
                        onClick={() => setOpenRefundModal(true)}
                      >
                        <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Registrar
                        devolución
                      </Button>
                    )}
                  </div>
                )}

                {canRegisterPayment && (
                  <Button
                    className="h-12 w-full bg-emerald-600 text-base font-bold text-white shadow-sm hover:bg-emerald-700"
                    onClick={() => setOpenPaymentModal(true)}
                  >
                    + Registrar abono
                  </Button>
                )}

                {readOnlyNotice && (
                  <p
                    role="note"
                    className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600"
                  >
                    <Lock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    {readOnlyNotice}
                  </p>
                )}

                <div className="space-y-2 pt-2">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase">
                    Historial de Movimientos
                  </h4>
                  <BookingLedgerTimeline
                    payments={titular.payments}
                    charges={ledger?.charges ?? []}
                    tourCurrency={currency}
                    canVoid={canVoidPayments}
                    onVoidPayment={setPaymentToVoid}
                    onVoidCharge={setChargeToVoid}
                  />
                </div>
              </section>
            )}

            {/* ZONA CRÍTICA */}
            {canCancelBooking && (
              <div className="pt-8">
                <hr className="mb-8 border-slate-200" />
                <section className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold tracking-wider text-red-600 uppercase">
                    <AlertTriangle className="h-4 w-4" /> Peligro
                  </div>
                  <Button
                    variant="outline"
                    className="w-full border-red-200 font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => setIsCancelOpen(true)}
                  >
                    Cancelar reserva completa
                  </Button>
                </section>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {titular && (
        <RegisterPaymentModal
          isOpen={openPaymentModal}
          onClose={() => {
            setOpenPaymentModal(false);
            setCorrectionData(null);
          }}
          bookingId={titular.bookingId}
          tourId={tourId}
          tourCurrency={tourCurrency}
          balance={titular.balance}
          correctionData={correctionData}
          holderName={titular.fullName}
          canWrite={canWrite}
          isTourClosed={isTourClosed || (Boolean(isAuditMode) && !isCancelledBooking)}
          isBookingCancelled={isCancelledBooking}
        />
      )}

      {titular && titularSurplus > 0 && (
        <RegisterPaymentModal
          isOpen={openRefundModal}
          onClose={() => setOpenRefundModal(false)}
          bookingId={titular.bookingId}
          tourId={tourId}
          tourCurrency={tourCurrency}
          balance={titularSurplus}
          mode={PAYMENT_TYPE.REFUND}
          holderName={titular.fullName}
        />
      )}

      {titular && (
        <BookingResolutionDialog
          isOpen={isCancelOpen}
          mode={RESOLUTION_MODE.CANCEL_BOOKING}
          titular={titular}
          passengerName={titular.fullName}
          tourCurrency={currency}
          isSubmitting={isCancelling}
          onConfirm={(resolution) =>
            cancelFullBooking(
              { bookingId: titular.bookingId, tourId, resolution },
              {
                onSuccess: () => {
                  setIsCancelOpen(false);
                  onClose();
                },
              },
            )
          }
          onClose={() => setIsCancelOpen(false)}
        />
      )}

      <VoidChargeModal
        isOpen={!!chargeToVoid}
        onClose={() => setChargeToVoid(null)}
        amountFormatted={money(chargeToVoid?.amount ?? 0)}
        isSubmitting={isVoidingCharge}
        onConfirm={(reason) => {
          if (!chargeToVoid) return;
          voidCharge(
            { bookingId: traveler.bookingId, chargeId: chargeToVoid.id, data: { reason } },
            { onSuccess: () => setChargeToVoid(null) },
          );
        }}
      />

      <VoidPaymentModal
        isOpen={!!paymentToVoid}
        onClose={() => setPaymentToVoid(null)}
        onConfirmVoid={handleVoidOnly}
        // Una reserva cancelada ya no acepta abonos: solo se anula (sin volver a capturar).
        onVoidAndRecapture={isCancelledBooking ? undefined : handleVoidAndCorrect}
        note={
          isCancelledBooking
            ? "La reserva está cancelada: la retención se ajustará a lo que realmente se pagó."
            : undefined
        }
        isSubmitting={isVoiding}
        travelerName={traveler.fullName}
        amountFormatted={money(paymentToVoid?.amount ?? 0)}
      />
    </>
  );
}
