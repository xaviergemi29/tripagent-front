import { describe, expect, it } from "vitest";
import {
  applyBoardingChange,
  formatBoardingRoom,
  getDefaultBoardingFilter,
} from "../utils/boarding.util";

const items = [
  { id: "1", boardedAt: null },
  { id: "2", boardedAt: "2026-11-23T12:00:00Z" },
];

describe("boarding.util (RB-MAN-002)", () => {
  it("'Faltan' por defecto con el tour EN CURSO; 'Todos' en otro estado", () => {
    expect(getDefaultBoardingFilter("EN CURSO")).toBe("missing");
    expect(getDefaultBoardingFilter("PRÓXIMO")).toBe("all");
    expect(getDefaultBoardingFilter("FINALIZADO")).toBe("all");
  });

  it("habitación: número o nombre por camas, y hotel solo si se pide", () => {
    const room = {
      hotelName: "Hotel Sierra",
      roomNumber: null,
      matrimonialBeds: 0,
      singleBeds: 2,
      typeIndex: 2,
    };
    expect(formatBoardingRoom(room, false)).toBe("Doble · 2 individuales #2");
    expect(formatBoardingRoom({ ...room, matrimonialBeds: 1, singleBeds: 0 }, false)).toBe(
      "Matrimonial #2",
    );
    // Sin camas registradas: nombre genérico.
    expect(formatBoardingRoom({ ...room, matrimonialBeds: 0, singleBeds: 0 }, false)).toBe(
      "Habitación #2",
    );
    expect(formatBoardingRoom({ ...room, roomNumber: "102" }, true)).toBe(
      "Hab. 102 · Hotel Sierra",
    );
  });

  it("cambio optimista: marca o desmarca solo el renglón indicado", () => {
    const now = new Date("2026-11-23T18:00:00Z");
    const marked = applyBoardingChange(items, (i) => i.id === "1", true, now);
    expect(marked[0]!.boardedAt).toBe("2026-11-23T18:00:00.000Z");
    expect(marked[1]).toBe(items[1]);
    expect(applyBoardingChange(items, (i) => i.id === "2", false)[1]!.boardedAt).toBeNull();
  });
});
