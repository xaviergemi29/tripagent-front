import { BOOKING_STATUS, PAYMENT_TYPE } from "@/shared/constants/domain.constants";
import type {
  PaymentRecordOutput,
  TitularRowOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";

/**
 * Lógica de presentación de `RegisterPaymentModal` (atajos, vista previa y aviso de posible
 * duplicado). Los saldos y el derecho a asiento los calcula la API; aquí solo se comparan.
 */

const MONEY_EPSILON = 0.005;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

/** Datos del anticipo de la reserva (`hasSeatRight`, `requiredDeposit` y lo pagado, de la API). */
export interface DepositInfo {
  hasSeatRight: boolean;
  requiredDeposit: number;
  paidAmount: number;
}

/** Lo que falta para cubrir el anticipo (0 si ya está cubierto). */
export function getDepositShortfall(deposit: DepositInfo | undefined): number {
  if (!deposit || deposit.hasSeatRight) return 0;
  return roundMoney(Math.max(0, deposit.requiredDeposit - deposit.paidAmount));
}

/**
 * Monto del atajo «Cubrir anticipo», o `null` si no aplica: solo si falta anticipo y lo que falta
 * es menor al saldo pendiente (si no, «Liquidar saldo» ya lo cubre).
 */
export function getDepositShortcutAmount(
  deposit: DepositInfo | undefined,
  balance: number,
): number | null {
  const shortfall = getDepositShortfall(deposit);
  return shortfall > 0 && shortfall < balance - MONEY_EPSILON ? shortfall : null;
}

/** ¿Este abono completa el anticipo que hoy no está cubierto? */
export function coversDeposit(deposit: DepositInfo | undefined, amount: number): boolean {
  const shortfall = getDepositShortfall(deposit);
  return shortfall > 0 && amount >= shortfall - MONEY_EPSILON;
}

/**
 * Abono vigente (no anulado) por el mismo monto registrado en las últimas 24 h: posible
 * comprobante repetido (PQ-C4). Solo avisa; nunca bloquea.
 */
export function findRecentDuplicatePayment(
  payments: readonly PaymentRecordOutput[] | undefined,
  amount: number,
  now: Date = new Date(),
): PaymentRecordOutput | null {
  if (!payments?.length || !(amount > 0)) return null;
  const voidedIds = new Set(
    payments
      .filter((payment) => payment.type === PAYMENT_TYPE.VOID && payment.voidedPaymentId)
      .map((payment) => payment.voidedPaymentId),
  );
  return (
    payments.find((payment) => {
      if (payment.type !== PAYMENT_TYPE.PAYMENT || voidedIds.has(payment.id)) return false;
      if (Math.abs(Math.abs(payment.amount) - amount) > MONEY_EPSILON) return false;
      const elapsed = now.getTime() - new Date(payment.createdAt).getTime();
      return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= DUPLICATE_WINDOW_MS;
    }) ?? null
  );
}

/** Reserva desde la que se abre el modal de abono o devolución (una sola instancia). */
export interface PaymentModalTarget {
  bookingId: string;
  holderName: string;
  /** Saldo pendiente (abono) o saldo a reembolsar (devolución). */
  balance: number;
  mode: typeof PAYMENT_TYPE.PAYMENT | typeof PAYMENT_TYPE.REFUND;
  /** Resumen de la cabecera: total de la reserva y pagado neto. */
  summary?: { total: number; paid: number };
  deposit?: DepositInfo;
  /** Movimientos de la reserva para el aviso de posible duplicado. */
  payments?: readonly PaymentRecordOutput[];
  /** "Anular y volver a capturar": monto y método del abono anulado. */
  correctionData?: { amount: number; method: PaymentRecordOutput["method"] } | null;
  isBookingCancelled?: boolean;
  /** El Drawer puede declarar el tour cerrado (Modo Auditoría) aunque el contenedor no lo sepa. */
  isTourClosed?: boolean;
}

/**
 * Destino del modal a partir del titular del dashboard. En modo abono el saldo es lo pendiente; en
 * devolución, el saldo a favor (`refundableSurplus`).
 */
export function buildPaymentTarget(
  titular: TitularRowOutput,
  mode: PaymentModalTarget["mode"] = PAYMENT_TYPE.PAYMENT,
  extra: Pick<PaymentModalTarget, "correctionData" | "isTourClosed"> = {},
): PaymentModalTarget {
  const refundableSurplus = titular.refundableSurplus ?? 0;
  const total =
    titular.ledger?.totalObligation ?? titular.paidAmount + titular.balance - refundableSurplus;
  const paid = titular.ledger?.netPaid ?? titular.paidAmount;
  return {
    bookingId: titular.bookingId,
    holderName: titular.fullName,
    balance: mode === PAYMENT_TYPE.REFUND ? refundableSurplus : titular.balance,
    mode,
    summary: { total, paid },
    deposit: {
      hasSeatRight: titular.hasSeatRight,
      requiredDeposit: titular.requiredDeposit,
      paidAmount: titular.paidAmount,
    },
    payments: titular.payments,
    isBookingCancelled: titular.bookingStatus === BOOKING_STATUS.CANCELLED,
    ...extra,
  };
}

/**
 * ¿Se ofrece «Registrar abono» directo en la fila o tarjeta? Lista operable (fuera de Modo
 * Auditoría, que ya incluye Solo Lectura y el filtro «Canceladas»), reserva vigente y saldo > 0.
 */
export function canOfferDirectPayment(
  titular: Pick<TitularRowOutput, "bookingStatus" | "balance">,
  isReadOnly: boolean | undefined,
): boolean {
  return !isReadOnly && titular.bookingStatus !== BOOKING_STATUS.CANCELLED && titular.balance > 0;
}
