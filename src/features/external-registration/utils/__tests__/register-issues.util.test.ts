import { describe, expect, it } from "vitest";
import { parseApiIssues } from "@/lib/api-issue";
import {
  describeRegisterIssues,
  getFirstErrorStep,
  mapRegisterIssues,
} from "../register-issues.util";

describe("mapRegisterIssues", () => {
  it("ubica los campos del titular en el paso 0", () => {
    const result = mapRegisterIssues(
      [{ path: ["mainClient", "emergencyContactPhone"], message: "Teléfono inválido" }],
      2,
    );
    expect(result).toEqual([
      { field: "mainClient.emergencyContactPhone", message: "Teléfono inválido", step: 0 },
    ]);
  });

  it("ubica los acompañantes por su índice numérico (paso = índice + 1)", () => {
    const result = mapRegisterIssues(
      [
        { path: ["companions", 1, "whatsappPhone"], message: "A" },
        { path: ["companions", 0, "birthDate"], message: "B" },
      ],
      2,
    );
    expect(result).toEqual([
      { field: "companions.1.whatsappPhone", message: "A", step: 2 },
      { field: "companions.0.birthDate", message: "B", step: 1 },
    ]);
    expect(getFirstErrorStep(result)).toBe(1);
  });

  it("el error del país de un teléfono se muestra en el teléfono", () => {
    const result = mapRegisterIssues(
      [{ path: ["mainClient", "whatsappCountry"], message: "País inválido" }],
      0,
    );
    expect(result[0]?.field).toBe("mainClient.whatsappPhone");
  });

  it("la casilla de privacidad va al paso de revisión", () => {
    const result = mapRegisterIssues(
      [{ path: ["privacyNoticeAccepted"], message: "Obligatoria" }],
      2,
    );
    expect(result).toEqual([{ field: "privacyNoticeAccepted", message: "Obligatoria", step: 3 }]);
  });

  it("ignora paths sin campo, acompañantes fuera de rango, índices no numéricos y nombres heredados", () => {
    const result = mapRegisterIssues(
      [
        { path: ["token"], message: "x" },
        { path: ["hasCompanions"], message: "x" },
        { path: [], message: "x" },
        { path: ["companions", 5, "fullName"], message: "x" },
        { path: ["companions", -1, "fullName"], message: "x" },
        { path: ["companions", "1", "fullName"], message: "x" },
        { path: ["companions", 0, "toString"], message: "x" },
        { path: ["mainClient", "constructor"], message: "x" },
        { path: ["mainClient"], message: "x" },
      ],
      1,
    );
    expect(result).toEqual([]);
    expect(getFirstErrorStep(result)).toBeNull();
  });

  it("un campo repetido conserva el primer mensaje", () => {
    const result = mapRegisterIssues(
      [
        { path: ["mainClient", "fullName"], message: "Primero" },
        { path: ["mainClient", "fullName"], message: "Segundo" },
      ],
      0,
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.message).toBe("Primero");
  });
});

describe("describeRegisterIssues", () => {
  it("sin issues devuelve null (el llamador usa su mensaje genérico)", () => {
    expect(describeRegisterIssues([])).toBeNull();
  });

  it("antepone la persona y cuenta los errores restantes", () => {
    expect(
      describeRegisterIssues([{ path: ["mainClient", "email"], message: "Correo inválido" }]),
    ).toBe("Titular: Correo inválido");
    expect(
      describeRegisterIssues([
        { path: ["token"], message: "Token inválido" },
        { path: ["companions", 0, "fullName"], message: "Nombre corto" },
      ]),
    ).toBe("Token inválido (y 1 error más)");
  });
});

describe("parseApiIssues", () => {
  it("conserva solo los issues bien formados y tolera cualquier otra cosa", () => {
    expect(
      parseApiIssues([
        { path: ["companions", 1, "whatsappPhone"], message: "Mal" },
        { path: "mainClient.email", message: "Mal" },
        { path: ["a"], message: "" },
        null,
        "texto",
      ]),
    ).toEqual([{ path: ["companions", 1, "whatsappPhone"], message: "Mal" }]);
    expect(parseApiIssues(undefined)).toEqual([]);
    expect(parseApiIssues({})).toEqual([]);
  });
});
