import { describe, expect, it } from "vitest";
import { getFinanceKpis } from "../finance-kpis.util";

const metrics = (overrides: { collected?: number; netCollected?: number } = {}) => ({
  revenue: { projected: 40_000, collected: overrides.collected ?? 0 },
  ...(overrides.netCollected !== undefined && {
    cashSummary: {
      seatObligations: 0,
      retentionCharges: 0,
      paymentsIn: 0,
      refundsOut: 0,
      netCollected: overrides.netCollected,
      mxn: null,
    },
  }),
});

describe("getFinanceKpis (OBS-018)", () => {
  it("reservas parciales: el saldo es solo lo que deben las reservas, no proyectado − cobrado", () => {
    // Tour de 40 lugares a $1,000, 10 vendidos y $5,000 cobrados: antes "Por recaudar $35,000".
    const finance = getFinanceKpis(metrics({ netCollected: 5_000 }), [
      { balance: 3_000, ledger: undefined },
      { balance: 2_000, ledger: undefined },
    ]);
    expect(finance).toEqual({
      collected: 5_000,
      activePendingBalance: 5_000,
      projectedTotal: 40_000,
      hasActiveBookings: true,
    });
  });

  it("liquidado al 100 % de lo vendido con asientos vacíos: $0 por cobrar", () => {
    const finance = getFinanceKpis(metrics({ netCollected: 10_000 }), [
      { balance: 0, ledger: undefined },
    ]);
    expect(finance.activePendingBalance).toBe(0);
    expect(finance.hasActiveBookings).toBe(true);
    expect(finance.projectedTotal).toBe(40_000);
  });

  it("sin reservas: nada por cobrar y sin reservas activas", () => {
    const finance = getFinanceKpis(metrics(), []);
    expect(finance).toEqual({
      collected: 0,
      activePendingBalance: 0,
      projectedTotal: 40_000,
      hasActiveBookings: false,
    });
  });

  it("un saldo a favor no compensa la deuda de otra reserva", () => {
    const finance = getFinanceKpis(metrics(), [
      { balance: -500, ledger: undefined },
      { balance: 800, ledger: undefined },
    ]);
    expect(finance.activePendingBalance).toBe(800);
  });

  it("usa el saldo del libro (`ledger.balance`) si viene y la caja neta del Corte de Caja", () => {
    const ledger = {
      seats: 1,
      unitPrice: 1_000,
      baseActive: 1_000,
      charges: [],
      chargesTotal: 0,
      totalObligation: 1_000,
      netPaid: 400,
      balance: 600,
      refundableSurplus: 0,
    };
    const finance = getFinanceKpis(metrics({ collected: 400, netCollected: 650 }), [
      { balance: 0, ledger },
    ]);
    expect(finance.activePendingBalance).toBe(600);
    // Incluye una retención de una reserva cancelada, igual que el Corte de Caja.
    expect(finance.collected).toBe(650);
  });

  it("sin cashSummary (respuesta anterior) cae a revenue.collected", () => {
    expect(getFinanceKpis(metrics({ collected: 1_200 }), []).collected).toBe(1_200);
  });
});
