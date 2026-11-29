import { describe, expect, it } from "vitest";
import { buildPendingAccountSummary } from "../pending-account-summary.util";

const statement = (netPaid: number, seats = 2, unitPrice = 1000) => ({
  concepts: {
    seats,
    unitPrice,
    baseActive: seats * unitPrice,
    charges: [],
    totalObligation: seats * unitPrice,
  },
  cash: { paymentsTotal: netPaid, refundsTotal: 0, netPaid },
  balance: seats * unitPrice - netPaid,
});

describe("buildPendingAccountSummary", () => {
  it("anticipo del grupo + restante, con monto por persona", () => {
    expect(
      buildPendingAccountSummary({
        totalAmount: 2000,
        depositAmount: 600,
        statement: statement(0),
      }),
    ).toMatchObject({
      depositDue: 600,
      remaining: 1400,
      depositPerPerson: 300,
      hasDepositBlock: true,
    });
  });

  it("abono que cubre el anticipo: sin bloque 1 y el restante baja", () => {
    expect(
      buildPendingAccountSummary({
        totalAmount: 2000,
        depositAmount: 600,
        statement: statement(800),
      }),
    ).toMatchObject({ depositDue: 0, remaining: 1200, hasDepositBlock: false });
  });

  it("anticipo nulo o 0: todo es restante", () => {
    for (const depositAmount of [null, 0]) {
      expect(
        buildPendingAccountSummary({ totalAmount: 2000, depositAmount, statement: statement(0) }),
      ).toMatchObject({ depositDue: 0, remaining: 2000, hasDepositBlock: false });
    }
  });

  it("nunca negativos: anticipo mayor al total o pagado mayor al total", () => {
    expect(
      buildPendingAccountSummary({ totalAmount: 500, depositAmount: 900, statement: null }),
    ).toMatchObject({ depositDue: 500, remaining: 0, seats: null, depositPerPerson: null });
    expect(
      buildPendingAccountSummary({
        totalAmount: 2000,
        depositAmount: 600,
        statement: statement(2500),
      }),
    ).toMatchObject({ depositDue: 0, remaining: 0 });
  });
});
