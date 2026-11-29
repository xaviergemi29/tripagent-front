import type { BookingLedgerOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";

/**
 * Vista previa del modal de resolución (baja de un pasajero o cancelación total). Espejo puro de la
 * ecuación del libro contable de la API (`computeBookingLedger`), que es quien aplica y valida:
 *
 * - obligación = lugares × precio pactado + cargos vigentes (una cancelación total deja 0 lugares);
 * - pagado neto = abonos vigentes − devoluciones;
 * - saldo = obligación − pagado neto (< 0 = saldo a favor).
 *
 * "Disponible" = pagado neto − cargos vigentes: el dinero que se puede retener o devolver.
 * Topes: baja → retención + devolución ≤ min(disponible, precio pactado); cancelación total →
 * retención + devolución = disponible. Si cambia la regla en la API, cambia aquí también.
 */

export const RESOLUTION_MODE = {
  REMOVE_PASSENGER: "REMOVE_PASSENGER",
  CANCEL_BOOKING: "CANCEL_BOOKING",
} as const;
export type ResolutionMode = (typeof RESOLUTION_MODE)[keyof typeof RESOLUTION_MODE];

type LedgerInput = Pick<
  BookingLedgerOutput,
  "seats" | "unitPrice" | "baseActive" | "chargesTotal" | "netPaid"
>;

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

/** Dinero que se puede retener o devolver (nunca negativo). */
export const getResolutionAvailable = (ledger: LedgerInput): number =>
  roundMoney(Math.max(0, ledger.netPaid - ledger.chargesTotal));

/** Máximo de retención + devolución según el modo. */
export const getResolutionCap = (ledger: LedgerInput, mode: ResolutionMode): number => {
  const available = getResolutionAvailable(ledger);
  return mode === RESOLUTION_MODE.CANCEL_BOOKING
    ? available
    : roundMoney(Math.min(available, ledger.unitPrice));
};

/** Cómo queda la reserva tras la resolución (misma ecuación de la API). */
export function previewBookingResolution(input: {
  ledger: LedgerInput;
  mode: ResolutionMode;
  retentionAmount: number;
  refundAmount: number;
}) {
  const { ledger, mode } = input;
  const seats = mode === RESOLUTION_MODE.CANCEL_BOOKING ? 0 : Math.max(0, ledger.seats - 1);
  const baseActive = roundMoney(seats * ledger.unitPrice);
  const chargesTotal = roundMoney(ledger.chargesTotal + input.retentionAmount);
  const totalObligation = roundMoney(baseActive + chargesTotal);
  const netPaid = roundMoney(ledger.netPaid - input.refundAmount);
  const balance = roundMoney(totalObligation - netPaid);
  return {
    seats,
    baseActive,
    chargesTotal,
    totalObligation,
    netPaid,
    balance,
    refundableSurplus: balance < 0 ? -balance : 0,
  };
}

/**
 * Error de topes (o null). En la cancelación total la suma debe igualar lo disponible: la reserva
 * cierra en $0.
 */
export function getResolutionAmountsError(input: {
  ledger: LedgerInput;
  mode: ResolutionMode;
  retentionAmount: number;
  refundAmount: number;
  formatMoney: (value: number) => string;
}): string | null {
  const { retentionAmount, refundAmount, formatMoney } = input;
  if (retentionAmount < 0 || refundAmount < 0) return "Los montos no pueden ser negativos.";
  const cap = getResolutionCap(input.ledger, input.mode);
  const sum = roundMoney(retentionAmount + refundAmount);
  if (input.mode === RESOLUTION_MODE.CANCEL_BOOKING) {
    return Math.abs(sum - cap) > 0.005
      ? `Retención + devolución debe sumar ${formatMoney(cap)} (todo lo disponible).`
      : null;
  }
  return sum > cap + 0.005 ? `Retención + devolución no puede superar ${formatMoney(cap)}.` : null;
}
