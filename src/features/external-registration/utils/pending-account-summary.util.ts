import type { BookingStatementOutput } from "@/shared/schemas/booking-statement.schema";

export interface PendingAccountSummary {
  /** Total de la reserva (`statement.concepts.totalObligation`; sin `statement`, `totalAmount`). */
  total: number;
  /** Lugares apartados y precio pactado por lugar; `null` si la API no envió `statement`. */
  seats: number | null;
  unitPrice: number | null;
  /** Abonos válidos netos ya recibidos (0 si no hay `statement`). */
  paid: number;
  /** Anticipo que aún falta cubrir para confirmar (0 si ya está cubierto o no hay anticipo). */
  depositDue: number;
  /** Anticipo por persona (anticipo del grupo ÷ lugares), solo con más de 1 lugar y anticipo pendiente. */
  depositPerPerson: number | null;
  /** Lo que se paga después del anticipo (o el total pendiente si no hay anticipo). */
  remaining: number;
  hasDepositBlock: boolean;
}

/**
 * Presentación del "Resumen de tu cuenta" en PENDING_PAYMENT. No calcula reglas de negocio: parte de
 * lo que envía la API (`booking.totalAmount`, `booking.depositAmount` = anticipo por persona ×
 * lugares apartados, `statement`) y solo los reparte en "anticipo de hoy" y "restante", sin negativos.
 */
export function buildPendingAccountSummary(input: {
  totalAmount: number;
  depositAmount: number | null;
  statement?: BookingStatementOutput | null;
}): PendingAccountSummary {
  const { statement } = input;
  const total = statement?.concepts.totalObligation ?? input.totalAmount;
  const paid = Math.max(0, statement?.cash.netPaid ?? 0);
  const seats = statement?.concepts.seats ?? null;
  const groupDeposit = input.depositAmount && input.depositAmount > 0 ? input.depositAmount : 0;
  const deposit = Math.min(groupDeposit, total);

  const depositDue = Math.max(0, deposit - paid);
  const remaining = Math.max(0, total - Math.max(deposit, paid));
  return {
    total,
    seats,
    unitPrice: statement?.concepts.unitPrice ?? null,
    paid,
    depositDue,
    depositPerPerson: depositDue > 0 && seats !== null && seats > 1 ? groupDeposit / seats : null,
    remaining,
    hasDepositBlock: depositDue > 0,
  };
}
