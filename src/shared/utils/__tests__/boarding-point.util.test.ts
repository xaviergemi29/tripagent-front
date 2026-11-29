import { describe, expect, it } from "vitest";
import { formatBoardingPointLabel, resolveBoardingPointDisplay } from "../boarding-point.util";

describe("resolveBoardingPointDisplay", () => {
  it("prefiere el punto resuelto por la API (ubicación y hora)", () => {
    expect(
      resolveBoardingPointDisplay({
        boardingPoint: "bp-1",
        boardingPointDetails: { location: "Plaza Xalapeña", time: "06:00" },
      }),
    ).toEqual({ location: "Plaza Xalapeña", time: "06:00" });
  });

  it("sin coincidencia muestra el texto guardado, nunca un UUID", () => {
    expect(resolveBoardingPointDisplay({ boardingPoint: "  Gasolinera Las Trancas " })).toEqual({
      location: "Gasolinera Las Trancas",
      time: null,
    });
    expect(
      resolveBoardingPointDisplay({ boardingPoint: "92779764-2131-4c4b-8153-398fbd74bfad" }),
    ).toBeNull();
    expect(resolveBoardingPointDisplay({ boardingPoint: "   " })).toBeNull();
    expect(resolveBoardingPointDisplay({})).toBeNull();
  });
});

describe("resolveBoardingPointDisplay / formatBoardingPointLabel: hora guardada", () => {
  it("separa el formato guardado 'ubicación (HH:mm)' y lo muestra en 12 h", () => {
    expect(resolveBoardingPointDisplay({ boardingPoint: "Plaza Américas (18:30)" })).toEqual({
      location: "Plaza Américas",
      time: "18:30",
    });
    expect(formatBoardingPointLabel({ boardingPoint: "Plaza Américas (18:30)" })).toBe(
      "Plaza Américas · 6:30 PM",
    );
    expect(
      formatBoardingPointLabel({
        boardingPoint: "bp-1",
        boardingPointDetails: { location: "Centro", time: "06:00" },
      }),
    ).toBe("Centro · 6:00 AM");
    expect(formatBoardingPointLabel({ boardingPoint: "Gasolinera" })).toBe("Gasolinera");
    expect(formatBoardingPointLabel({ boardingPoint: null })).toBeNull();
  });
});
