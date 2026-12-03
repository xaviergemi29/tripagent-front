import { describe, expect, it } from "vitest";
import { PASSENGER_ROLE } from "@/shared/constants/domain.constants";
import { paymentFormSchema, voidPaymentInputSchema } from "../payment.schema";
import {
  buildTransferPassengerSchema,
  type TransferPassengerFormInput,
} from "../transfer-passenger.schema";

// Formularios del Centro de Control. Replican las reglas de la API (transferencia: regla 14).

const pathsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => i.path.join("."));

describe("transferPassengerSchema", () => {
  const transferPassengerSchema = buildTransferPassengerSchema({ hasBoardingPoints: false });
  const adult: TransferPassengerFormInput = {
    role: PASSENGER_ROLE.COMPANION,
    isMinor: false,
    fullName: "Carlos Pérez",
    whatsapp: "2281234567",
    whatsappCountry: "MX",
    email: "carlos@correo.mx",
    inheritTitularBoardingPoint: true,
    boardingPointId: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactCountry: "MX",
  };

  it("acepta un adulto con WhatsApp y correo", () => {
    expect(transferPassengerSchema.safeParse(adult).success).toBe(true);
  });

  it("un adulto exige WhatsApp; el correo es opcional pero con formato válido", () => {
    expect(
      pathsOf(transferPassengerSchema.safeParse({ ...adult, whatsapp: "", email: "" })),
    ).toEqual(["whatsapp"]);
    expect(transferPassengerSchema.safeParse({ ...adult, email: "" }).success).toBe(true);
    expect(pathsOf(transferPassengerSchema.safeParse({ ...adult, email: "mal@" }))).toEqual([
      "email",
    ]);
  });

  it("un menor (acompañante) no necesita WhatsApp ni correo", () => {
    expect(
      transferPassengerSchema.safeParse({ ...adult, isMinor: true, whatsapp: "", email: "" })
        .success,
    ).toBe(true);
  });

  it("el titular nunca puede ser menor (es el responsable financiero)", () => {
    const result = transferPassengerSchema.safeParse({
      ...adult,
      role: PASSENGER_ROLE.TITULAR,
      isMinor: true,
    });
    expect(pathsOf(result)).toContain("isMinor");
  });

  it("los teléfonos capturados deben ser válidos para el país elegido", () => {
    expect(pathsOf(transferPassengerSchema.safeParse({ ...adult, whatsapp: "228123" }))).toContain(
      "whatsapp",
    );
    expect(
      pathsOf(transferPassengerSchema.safeParse({ ...adult, emergencyContactPhone: "12345" })),
    ).toContain("emergencyContactPhone");
    // Un número de EE. UU. es válido con su país y no con México (+52).
    expect(
      transferPassengerSchema.safeParse({
        ...adult,
        whatsapp: "2125551234",
        whatsappCountry: "US",
      }).success,
    ).toBe(true);
    expect(
      pathsOf(transferPassengerSchema.safeParse({ ...adult, whatsapp: "+12125551234" })),
    ).toContain("whatsapp");
  });

  it("recorta espacios antes de validar", () => {
    expect(transferPassengerSchema.parse({ ...adult, fullName: "  Carlos Pérez  " }).fullName).toBe(
      "Carlos Pérez",
    );
    expect(pathsOf(transferPassengerSchema.safeParse({ ...adult, fullName: "  Al " }))).toContain(
      "fullName",
    );
  });

  describe("punto de abordaje (tour con puntos)", () => {
    const withPoints = buildTransferPassengerSchema({ hasBoardingPoints: true });

    it("el acompañante que hereda el punto del titular no necesita elegir uno", () => {
      expect(withPoints.safeParse(adult).success).toBe(true);
    });

    it("el acompañante que no hereda y el titular deben elegir un punto", () => {
      expect(
        pathsOf(withPoints.safeParse({ ...adult, inheritTitularBoardingPoint: false })),
      ).toEqual(["boardingPointId"]);
      expect(
        pathsOf(
          withPoints.safeParse({
            ...adult,
            role: PASSENGER_ROLE.TITULAR,
            inheritTitularBoardingPoint: false,
          }),
        ),
      ).toEqual(["boardingPointId"]);
      expect(
        withPoints.safeParse({
          ...adult,
          inheritTitularBoardingPoint: false,
          boardingPointId: "punto-1",
        }).success,
      ).toBe(true);
    });

    it("sin puntos en el tour no se exige elegir", () => {
      expect(
        transferPassengerSchema.safeParse({
          ...adult,
          role: PASSENGER_ROLE.TITULAR,
          inheritTitularBoardingPoint: false,
        }).success,
      ).toBe(true);
    });
  });
});

describe("paymentFormSchema", () => {
  it("el monto debe ser mayor a $0 y el método válido", () => {
    expect(
      paymentFormSchema.safeParse({ amount: 500, method: "TRANSFER", type: "PAYMENT" }).success,
    ).toBe(true);
    expect(
      pathsOf(paymentFormSchema.safeParse({ amount: 0, method: "TRANSFER", type: "PAYMENT" })),
    ).toContain("amount");
    expect(
      pathsOf(paymentFormSchema.safeParse({ amount: 100, method: "CRYPTO", type: "PAYMENT" })),
    ).toContain("method");
  });

  it("un reembolso también se captura en positivo (la API lo guarda negativo)", () => {
    expect(
      paymentFormSchema.safeParse({ amount: 300, method: "TRANSFER", type: "REFUND" }).success,
    ).toBe(true);
    expect(
      pathsOf(paymentFormSchema.safeParse({ amount: -300, method: "TRANSFER", type: "REFUND" })),
    ).toContain("amount");
  });
});

describe("voidPaymentInputSchema", () => {
  it("la anulación exige una razón detallada (5+ caracteres)", () => {
    const base = {
      bookingId: "92779764-2131-4c4b-8153-398fbd74bfad",
      paymentId: "a1a1a1a1-0000-4000-8000-000000000001",
    };
    expect(voidPaymentInputSchema.safeParse({ ...base, data: { reason: "Error" } }).success).toBe(
      true,
    );
    expect(pathsOf(voidPaymentInputSchema.safeParse({ ...base, data: { reason: "x" } }))).toContain(
      "data.reason",
    );
  });
});
