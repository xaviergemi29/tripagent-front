import { describe, expect, it } from "vitest";
import {
  getResolutionAmountsError,
  getResolutionAvailable,
  getResolutionCap,
  previewBookingResolution,
  RESOLUTION_MODE,
} from "../booking-resolution.util";

// Casos de aceptación del libro contable (tour $100, 2 lugares).
const ledger = { seats: 2, unitPrice: 100, baseActive: 200, chargesTotal: 0, netPaid: 100 };
const money = (value: number) => `$${value}`;

describe("previewBookingResolution (espejo de computeBookingLedger de la API)", () => {
  it("baja sin pagos: total 100, saldo 100", () => {
    const preview = previewBookingResolution({
      ledger: { ...ledger, netPaid: 0 },
      mode: RESOLUTION_MODE.REMOVE_PASSENGER,
      retentionAmount: 0,
      refundAmount: 0,
    });
    expect(preview).toMatchObject({ totalObligation: 100, balance: 100 });
  });

  it("pagados 100: transferir → saldo 0; retener 50 → total 150; devolver 50 → saldo 50", () => {
    const base = { ledger, mode: RESOLUTION_MODE.REMOVE_PASSENGER };
    expect(
      previewBookingResolution({ ...base, retentionAmount: 0, refundAmount: 0 }),
    ).toMatchObject({ totalObligation: 100, netPaid: 100, balance: 0 });
    expect(
      previewBookingResolution({ ...base, retentionAmount: 50, refundAmount: 0 }),
    ).toMatchObject({ chargesTotal: 50, totalObligation: 150, balance: 50 });
    expect(
      previewBookingResolution({ ...base, retentionAmount: 0, refundAmount: 50 }),
    ).toMatchObject({ netPaid: 50, balance: 50 });
  });

  it("pagados 200, retención 30 sin devolución: total 130 y saldo a favor 70", () => {
    const preview = previewBookingResolution({
      ledger: { ...ledger, netPaid: 200 },
      mode: RESOLUTION_MODE.REMOVE_PASSENGER,
      retentionAmount: 30,
      refundAmount: 0,
    });
    expect(preview).toMatchObject({ totalObligation: 130, balance: -70, refundableSurplus: 70 });
  });

  it("cancelación total: retención 40 + devolución 60 cierra en $0 sin lugares", () => {
    const preview = previewBookingResolution({
      ledger,
      mode: RESOLUTION_MODE.CANCEL_BOOKING,
      retentionAmount: 40,
      refundAmount: 60,
    });
    expect(preview).toMatchObject({ seats: 0, baseActive: 0, totalObligation: 40, balance: 0 });
  });
});

describe("topes de la resolución", () => {
  it("disponible = pagado neto − cargos vigentes; baja ≤ min(disponible, precio)", () => {
    expect(getResolutionAvailable({ ...ledger, netPaid: 200, chargesTotal: 50 })).toBe(150);
    expect(getResolutionCap({ ...ledger, netPaid: 200 }, RESOLUTION_MODE.REMOVE_PASSENGER)).toBe(
      100,
    );
    expect(getResolutionCap({ ...ledger, netPaid: 200 }, RESOLUTION_MODE.CANCEL_BOOKING)).toBe(200);
  });

  it("baja no supera el tope; cancelación total debe igualar lo disponible", () => {
    expect(
      getResolutionAmountsError({
        ledger,
        mode: RESOLUTION_MODE.REMOVE_PASSENGER,
        retentionAmount: 60,
        refundAmount: 50,
        formatMoney: money,
      }),
    ).toMatch(/no puede superar \$100/);
    expect(
      getResolutionAmountsError({
        ledger,
        mode: RESOLUTION_MODE.CANCEL_BOOKING,
        retentionAmount: 40,
        refundAmount: 50,
        formatMoney: money,
      }),
    ).toMatch(/debe sumar \$100/);
    expect(
      getResolutionAmountsError({
        ledger,
        mode: RESOLUTION_MODE.CANCEL_BOOKING,
        retentionAmount: 40,
        refundAmount: 60,
        formatMoney: money,
      }),
    ).toBeNull();
  });
});
