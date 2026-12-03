import type { TitularRowOutput } from "../schemas/tour-dashboard.schema";

export interface TourCancellationAmounts {
  /** Lo abonado por las reservas activas (`metrics.revenue.collected`). */
  collectedAmount: number;
  /** Lo que se devolverá a los viajeros: el `refundableTotal` que responderá la API. */
  refundableAmount: number;
  /** Penalizaciones de bajas anteriores que la agencia conserva (PQ-C6, Opción A). */
  retainedAmount: number;
}

const roundCents = (value: number): number => Math.round(value * 100) / 100;

/**
 * Vista previa del dinero por devolver al cancelar el tour (OBS-049). Espejo de
 * `POST /tours/:id/cancel`: cancela cada reserva activa sin penalización nueva, pero conserva los
 * cargos vigentes de bajas anteriores, así que por reserva se devuelve `máx(0, netPaid − chargesTotal)`
 * (= `ledger.refundableSurplus` tras cancelar). Sin `ledger` (respuesta anterior) usa
 * `paidAmount − retainedPenaltyTotal`. La API manda: esto solo es lo que muestra el diálogo.
 */
export function getTourCancellationAmounts(
  collectedAmount: number,
  activeBookings: readonly Pick<
    TitularRowOutput,
    "paidAmount" | "retainedPenaltyTotal" | "ledger"
  >[],
): TourCancellationAmounts {
  const refundable = activeBookings.reduce((sum, booking) => {
    const netPaid = booking.ledger?.netPaid ?? booking.paidAmount;
    const charges = booking.ledger?.chargesTotal ?? booking.retainedPenaltyTotal ?? 0;
    return sum + Math.max(0, netPaid - charges);
  }, 0);
  const refundableAmount = roundCents(refundable);
  return {
    collectedAmount,
    refundableAmount,
    retainedAmount: roundCents(Math.max(0, collectedAmount - refundableAmount)),
  };
}
