import { describe, expect, it } from "vitest";
import { staffShareGateSchema, staffShareOutputSchema } from "../schemas/staff-share.schema";
import { buildGate, buildPayload } from "./staff-share.fixtures";

describe("staffShareOutputSchema", () => {
  it("conserva teléfonos, grupo, moneda y saldo, pero descarta lo que la API no promete", () => {
    const parsed = staffShareOutputSchema.parse(buildPayload());
    expect(JSON.stringify(parsed)).not.toMatch(/whatsappPhone|amountPaid|522281234567|4321/);
    expect(parsed.passengers).toHaveLength(3);
    expect(parsed.passengers[0]).toMatchObject({
      phone: null,
      holderPhone: "+522281110000",
      groupKey: "grupo-ana",
      currency: "MXN",
      bookingBalance: 1500,
    });
  });

  it("es tolerante: valores raros caen a un respaldo y no tumban la vista", () => {
    const parsed = staffShareOutputSchema.parse(
      buildPayload({
        passengers: [
          { fullName: 5, passengerType: "ROBOT", seatRightStatus: "???", boardingPointCode: 7 },
        ],
        boardingPoints: "mal",
        blockedSeats: null,
      }),
    );
    expect(parsed.passengers[0]).toMatchObject({
      seatLabel: null,
      fullName: "Pasajero",
      passengerType: "ADULT",
      seatRightStatus: "PENDING_DEPOSIT",
      boardingPointCode: null,
    });
    expect(parsed.boardingPoints).toEqual([]);
    expect(parsed.blockedSeats).toEqual([]);
  });

  it("un croquis ilegible se trata como sin vehículo", () => {
    const parsed = staffShareOutputSchema.parse(
      buildPayload({ vehicle: { name: "X", layoutMap: "roto" } }),
    );
    expect(parsed.vehicle).toBeNull();
  });
});

describe("staffShareGateSchema", () => {
  it("la puerta del PIN trae agencia, tour y vigencia, sin pasajeros", () => {
    const parsed = staffShareGateSchema.parse({ ...buildGate(), passengers: [{ fullName: "X" }] });
    expect(parsed.requiresPin).toBe(true);
    expect(parsed.tour.title).toBe("Zacatlán de las manzanas");
    expect(JSON.stringify(parsed)).not.toContain("passengers");
  });

  it("rechaza una respuesta sin requiresPin (no es la puerta)", () => {
    expect(staffShareGateSchema.safeParse(buildPayload()).success).toBe(false);
  });
});
