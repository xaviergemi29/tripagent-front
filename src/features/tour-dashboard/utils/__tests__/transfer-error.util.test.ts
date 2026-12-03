import { describe, expect, it } from "vitest";
import { MINOR_HOLDER_ERROR } from "@/shared/utils/tour-date.util";
import {
  describeTransferError,
  mapTransferIssues,
  TRANSFER_MINOR_HOLDER_MESSAGE,
} from "../transfer-error.util";

describe("describeTransferError", () => {
  it("explica el titular menor que la API manda en `error` (no en `issues`)", () => {
    expect(describeTransferError({ status: 400, message: MINOR_HOLDER_ERROR })).toBe(
      TRANSFER_MINOR_HOLDER_MESSAGE,
    );
  });

  it("un 400 de validación usa su primer issue; el resto, el mensaje de la API", () => {
    expect(
      describeTransferError({
        status: 400,
        message: "Bad Request",
        issues: [
          {
            path: ["boardingPointId"],
            message: "Elige un punto de abordaje o hereda el del titular, no ambos",
          },
        ],
      }),
    ).toBe("Elige un punto de abordaje o hereda el del titular, no ambos");
    expect(
      describeTransferError({
        status: 409,
        message: "Esta persona ya tiene un lugar activo en este tour.",
      }),
    ).toBe("Esta persona ya tiene un lugar activo en este tour.");
    expect(describeTransferError({ status: 500, message: "" })).toMatch(/Intenta de nuevo/);
  });
});

describe("mapTransferIssues", () => {
  it("lleva cada issue a su campo (países → su teléfono) y descarta los ajenos al formulario", () => {
    expect(
      mapTransferIssues({
        status: 400,
        message: "",
        issues: [
          { path: ["whatsappCountry"], message: "País inválido" },
          { path: ["whatsapp"], message: "Repetido" },
          { path: ["passengerId"], message: "ID inválido" },
          { path: ["boardingPointId"], message: "Elige uno" },
        ],
      }),
    ).toEqual([
      { field: "whatsapp", message: "País inválido" },
      { field: "boardingPointId", message: "Elige uno" },
    ]);
  });
});
