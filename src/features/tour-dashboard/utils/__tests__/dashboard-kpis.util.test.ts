import { describe, expect, it } from "vitest";
import { getOccupancyKpi, getOccupancyTone, getSeatAssignmentKpi } from "../dashboard-kpis.util";

describe("getOccupancyKpi", () => {
  it("sin capacidad vendible pide asignar un vehículo", () => {
    const kpi = getOccupancyKpi({ max: 0, current: 0 });
    expect(kpi.status).toBe("NO_CAPACITY");
    expect(kpi.message).toBe("Asigna un vehículo para fijar cupo");
    expect(kpi.availableSeats).toBe(0);
    expect(kpi.percentage).toBe(0);
  });

  it("lugares libres con concordancia singular y plural", () => {
    expect(getOccupancyKpi({ max: 10, current: 9 }).message).toBe("1 lugar libre para vender");
    expect(getOccupancyKpi({ max: 10, current: 4 }).message).toBe("6 lugares libres para vender");
  });

  it("cupo lleno: 100 % vendido y tono rojo", () => {
    const kpi = getOccupancyKpi({ max: 10, current: 10 });
    expect(kpi.status).toBe("FULL");
    expect(kpi.message).toBe("Cupo completo (100 % vendido)");
    expect(kpi.tone).toBe("red");
  });

  it("sobreventa: nunca cifras negativas y la barra se topa en 100 %", () => {
    const one = getOccupancyKpi({ max: 10, current: 11 });
    expect(one.availableSeats).toBe(0);
    expect(one.overbookedSeats).toBe(1);
    expect(one.message).toBe("Cupo completo · 1 lugar excedido");
    expect(one.percentage).toBe(110);
    expect(one.barPercentage).toBe(100);

    expect(getOccupancyKpi({ max: 10, current: 13 }).message).toBe(
      "Cupo completo · 3 lugares excedidos",
    );
  });

  it("semáforo: 0–70 índigo, 71–99 esmeralda, 100+ rojo", () => {
    expect(getOccupancyTone(0)).toBe("indigo");
    expect(getOccupancyTone(70)).toBe("indigo");
    expect(getOccupancyTone(71)).toBe("emerald");
    expect(getOccupancyTone(99)).toBe("emerald");
    expect(getOccupancyTone(100)).toBe("red");
    expect(getOccupancyTone(130)).toBe("red");
  });
});

describe("getSeatAssignmentKpi", () => {
  it("subestado con concordancia", () => {
    expect(getSeatAssignmentKpi({ assigned: 5, total: 5, unassigned: 0 }).statusMessage).toBe(
      "100 % asignados",
    );
    expect(getSeatAssignmentKpi({ assigned: 4, total: 5, unassigned: 1 }).statusMessage).toBe(
      "Falta 1 por asignar",
    );
    expect(getSeatAssignmentKpi({ assigned: 2, total: 5, unassigned: 3 }).statusMessage).toBe(
      "Faltan 3 por asignar",
    );
  });

  it("pasajero en singular cuando el total es 1", () => {
    expect(getSeatAssignmentKpi({ assigned: 0, total: 1, unassigned: 1 }).totalLabel).toBe(
      "pasajero",
    );
    expect(getSeatAssignmentKpi({ assigned: 0, total: 2, unassigned: 2 }).totalLabel).toBe(
      "pasajeros",
    );
  });
});
