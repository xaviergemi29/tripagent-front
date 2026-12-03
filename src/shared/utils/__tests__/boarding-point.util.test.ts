import { describe, expect, it } from "vitest";
import {
  findTourBoardingPoint,
  formatBoardingPointLabel,
  resolveBoardingPointDisplay,
} from "../boarding-point.util";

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

describe("findTourBoardingPoint", () => {
  const points = [
    { id: "p-1", location: "Plaza Xalapa", time: "06:00" },
    { id: "p-2", location: "Las Ánimas", time: "06:30" },
  ];

  it("reconoce el id, la ubicación o «ubicación (hora)» sin distinguir mayúsculas (espejo de la API)", () => {
    expect(findTourBoardingPoint("p-2", points)?.id).toBe("p-2");
    expect(findTourBoardingPoint("  plaza xalapa ", points)?.id).toBe("p-1");
    expect(findTourBoardingPoint("Las Ánimas (06:30)", points)?.id).toBe("p-2");
  });

  it("devuelve null sin valor guardado o sin coincidencia", () => {
    expect(findTourBoardingPoint(null, points)).toBeNull();
    expect(findTourBoardingPoint("", points)).toBeNull();
    expect(findTourBoardingPoint("Gasolinera", points)).toBeNull();
  });
});
