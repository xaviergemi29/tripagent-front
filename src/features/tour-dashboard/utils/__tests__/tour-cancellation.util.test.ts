import { describe, expect, it } from "vitest";
import { getTourCancellationAmounts } from "../tour-cancellation.util";

const ledger = (netPaid: number, chargesTotal: number) => ({
  seats: 1,
  unitPrice: 1000,
  baseActive: 1000,
  charges: [],
  chargesTotal,
  totalObligation: 1000 + chargesTotal,
  netPaid,
  balance: 1000 + chargesTotal - netPaid,
  refundableSurplus: 0,
});

describe("getTourCancellationAmounts (OBS-049, PQ-C6 Opción A)", () => {
  it("Ana y Beto: conserva la retención de la baja anterior", () => {
    const amounts = getTourCancellationAmounts(2500, [
      { paidAmount: 1500, retainedPenaltyTotal: 500, ledger: ledger(1500, 500) },
      { paidAmount: 1000, retainedPenaltyTotal: 0, ledger: ledger(1000, 0) },
    ]);
    expect(amounts).toEqual({ collectedAmount: 2500, refundableAmount: 2000, retainedAmount: 500 });
  });

  it("sin retenciones devuelve todo lo cobrado", () => {
    expect(
      getTourCancellationAmounts(1000, [{ paidAmount: 1000, ledger: ledger(1000, 0) }]),
    ).toEqual({ collectedAmount: 1000, refundableAmount: 1000, retainedAmount: 0 });
  });

  it("una retención mayor a lo pagado no resta de otra reserva", () => {
    const amounts = getTourCancellationAmounts(1300, [
      { paidAmount: 300, ledger: ledger(300, 500) },
      { paidAmount: 1000, ledger: ledger(1000, 0) },
    ]);
    expect(amounts.refundableAmount).toBe(1000);
    expect(amounts.retainedAmount).toBe(300);
  });

  it("sin ledger (API anterior) usa paidAmount − retainedPenaltyTotal", () => {
    expect(
      getTourCancellationAmounts(800, [{ paidAmount: 800, retainedPenaltyTotal: 200 }])
        .refundableAmount,
    ).toBe(600);
  });

  it("sin reservas: todo en cero", () => {
    expect(getTourCancellationAmounts(0, [])).toEqual({
      collectedAmount: 0,
      refundableAmount: 0,
      retainedAmount: 0,
    });
  });
});
