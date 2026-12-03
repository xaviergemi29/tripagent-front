import type { TitularRowOutput, TourMetrics } from "../schemas/tour-dashboard.schema";

export interface FinanceKpis {
  /** Dinero neto realmente cobrado del tour (el mismo del Corte de Caja). */
  collected: number;
  /** Lo que aún deben las reservas activas; nunca incluye lugares sin vender. */
  activePendingBalance: number;
  /** Venta si se llenan todos los lugares vendibles (`capacidad vendible × precio`). */
  projectedTotal: number;
  hasActiveBookings: boolean;
}

const roundCents = (value: number): number => Math.round(value * 100) / 100;

/**
 * KPI "Finanzas & Cobranza" del Centro de Control (OBS-018). Separa la deuda real de las reservas
 * activas de la proyección al 100 %: el saldo por cobrar **no** es `proyectado − cobrado` (eso
 * incluiría los lugares vacíos). Todo sale de lo que ya entrega `GET /dashboards/:tourId`:
 * - `collected`: `cashSummary.netCollected` (abonos − devoluciones de todas las reservas, también
 *   las retenciones de canceladas); sin él, `revenue.collected` de respuestas anteriores.
 * - `activePendingBalance`: suma del saldo de cada reserva activa (`ledger.balance`, calculado por
 *   la API); un saldo a favor de una reserva no compensa la deuda de otra.
 */
export function getFinanceKpis(
  metrics: Pick<TourMetrics, "revenue" | "cashSummary">,
  activeBookings: readonly Pick<TitularRowOutput, "balance" | "ledger">[],
): FinanceKpis {
  const pending = activeBookings.reduce(
    (sum, booking) => sum + Math.max(0, booking.ledger?.balance ?? booking.balance),
    0,
  );
  return {
    collected: metrics.cashSummary?.netCollected ?? metrics.revenue.collected,
    activePendingBalance: roundCents(pending),
    projectedTotal: metrics.revenue.projected,
    hasActiveBookings: activeBookings.length > 0,
  };
}
