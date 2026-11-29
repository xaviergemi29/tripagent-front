import { describe, expect, it } from "vitest";
import { getVehicleOptionCapacityCheck, resolveTourMaxCapacity } from "../vehicle-capacity.util";

// Vista previa de la regla de la API (`PATCH /tours/:id/vehicle`, 2026-11-29).
describe("getVehicleOptionCapacityCheck", () => {
  const base = { occupiedSeats: 19, staffCapacity: 1, maxCapacity: 20 };

  it("el bug original: 19 ocupados + 1 de staff no caben en una Sprinter 14", () => {
    expect(getVehicleOptionCapacityCheck({ ...base, passengerSeats: 14 })).toEqual({
      status: "BLOCKED",
      reason: "COMMITTED",
      requiredSeats: 20,
    });
  });

  it("una unidad que no supera el staff se bloquea por STAFF_ONLY", () => {
    expect(
      getVehicleOptionCapacityCheck({
        passengerSeats: 2,
        occupiedSeats: 0,
        staffCapacity: 2,
        maxCapacity: 20,
      }),
    ).toMatchObject({ status: "BLOCKED", reason: "STAFF_ONLY", requiredSeats: 3 });
  });

  it("sin ocupados exige al menos 1 lugar a la venta", () => {
    expect(
      getVehicleOptionCapacityCheck({
        passengerSeats: 14,
        occupiedSeats: 0,
        staffCapacity: 1,
        maxCapacity: 14,
      }),
    ).toEqual({ status: "OK", requiredSeats: 2 });
  });

  it("alcanza justo (asientos = requeridos) y obliga a ajustar si es menor que maxCapacity", () => {
    expect(
      getVehicleOptionCapacityCheck({
        passengerSeats: 14,
        occupiedSeats: 12,
        staffCapacity: 1,
        maxCapacity: 20,
      }),
    ).toEqual({ status: "ADJUSTS", requiredSeats: 13, newMaxCapacity: 14 });
    expect(getVehicleOptionCapacityCheck({ ...base, passengerSeats: 20 }).status).toBe("OK");
  });

  it("una unidad más grande no cambia la capacidad", () => {
    expect(getVehicleOptionCapacityCheck({ ...base, passengerSeats: 50 })).toEqual({
      status: "OK",
      requiredSeats: 20,
    });
  });
});

describe("resolveTourMaxCapacity", () => {
  it("usa el explícito del dashboard o deduce vendible + staff", () => {
    expect(resolveTourMaxCapacity({ maxCapacity: 20, sellableCapacity: 5, staffCapacity: 1 })).toBe(
      20,
    );
    expect(resolveTourMaxCapacity({ sellableCapacity: 19, staffCapacity: 1 })).toBe(20);
  });
});
