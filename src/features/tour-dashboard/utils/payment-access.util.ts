/**
 * ¿Se puede registrar un abono nuevo en una reserva? Única regla del front para el Drawer
 * financiero (`TravelerDetailDrawer`) y la guardia de `RegisterPaymentModal`. La API es quien
 * decide (409 en Modo Auditoría o reserva cancelada, 402 en Solo Lectura); aquí solo se evita
 * ofrecer una acción que se rechazaría y se explica por qué.
 */

export const PAYMENT_BLOCK_REASON = {
  READ_ONLY: "READ_ONLY",
  TOUR_CLOSED: "TOUR_CLOSED",
  BOOKING_CANCELLED: "BOOKING_CANCELLED",
} as const;
export type PaymentBlockReason = (typeof PAYMENT_BLOCK_REASON)[keyof typeof PAYMENT_BLOCK_REASON];

export const PAYMENT_BLOCK_MESSAGE: Record<PaymentBlockReason, string> = {
  READ_ONLY: "Tu cuenta está en modo solo lectura: no se pueden registrar nuevos abonos.",
  TOUR_CLOSED: "Este tour ya cerró: el estado de cuenta es de solo consulta.",
  BOOKING_CANCELLED: "Esta reserva está cancelada: ya no recibe abonos.",
};

export interface PaymentAccessInput {
  /** La cuenta puede escribir (fuera de Modo Solo Lectura por suscripción). */
  canWrite: boolean;
  /** Tour FINALIZADO o CANCELADO (Modo Auditoría por el estado del tour). */
  isTourClosed: boolean;
  /** La reserva está cancelada. */
  isBookingCancelled: boolean;
}

/** Motivo por el que no se aceptan abonos, o `null` si se pueden registrar. */
export function getPaymentBlockReason({
  canWrite,
  isTourClosed,
  isBookingCancelled,
}: PaymentAccessInput): PaymentBlockReason | null {
  if (!canWrite) return PAYMENT_BLOCK_REASON.READ_ONLY;
  if (isTourClosed) return PAYMENT_BLOCK_REASON.TOUR_CLOSED;
  if (isBookingCancelled) return PAYMENT_BLOCK_REASON.BOOKING_CANCELLED;
  return null;
}
