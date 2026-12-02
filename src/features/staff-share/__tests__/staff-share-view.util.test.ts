import { describe, expect, it } from "vitest";
import {
  buildStaffContactMessage,
  buildStaffShareView,
  compareSeatLabels,
  toShortName,
  getStaffAccountState,
  getStaffContactTarget,
  rowMatchesFilters,
  sortStaffRows,
} from "../utils/staff-share-view.util";
import { parsedPayload } from "./staff-share.fixtures";

describe("buildStaffShareView", () => {
  const view = buildStaffShareView(parsedPayload());

  it("resuelve asientos: bloqueados para staff, ocupados y libres", () => {
    expect(view.seatsByLabel.get("1")?.status).toBe("STAFF");
    expect(view.seatsByLabel.get("4")?.status).toBe("STAFF");
    expect(view.seatsByLabel.get("2")?.status).toBe("OCCUPIED");
    expect(view.seatsByLabel.get("3")?.status).toBe("FREE");
  });

  it("ordena por asiento en orden natural y deja sin asiento al final", () => {
    expect(view.seatedRows.map((row) => row.passenger.seatLabel)).toEqual(["2", "10"]);
    expect(view.unseatedRows.map((row) => row.passenger.fullName)).toEqual(["Marta Gómez"]);
    expect(view.rows.map((row) => row.passenger.boardingKey)).toEqual([
      "key-ana",
      "key-luis",
      "key-marta",
    ]);
    expect(view.seatedRows[0].shortName).toBe("Ana T.");
    expect(view.seatedRows[1].point?.code).toBe("P2");
  });

  it("calcula el tamaño de cada grupo con groupKey", () => {
    expect(view.rows.map((row) => row.groupSize)).toEqual([2, 2, 1]);
  });

  it("filtra por punto y por nombre, titular o asiento (sin acentos)", () => {
    const [ana, luis] = view.seatedRows;
    expect(rowMatchesFilters(ana, { pointCode: "P2", query: "" })).toBe(false);
    expect(rowMatchesFilters(luis, { pointCode: "P2", query: "perez" })).toBe(true);
    expect(rowMatchesFilters(luis, { pointCode: null, query: "ana" })).toBe(true); // su titular
    expect(rowMatchesFilters(luis, { pointCode: null, query: "marta" })).toBe(false);
    expect(rowMatchesFilters(luis, { pointCode: null, query: "10" })).toBe(true); // asiento
  });

  it("ordena por grupo: reservas juntas con el titular primero", () => {
    const [ana, luis, marta] = view.rows;
    const sorted = sortStaffRows([luis, marta, ana], "group");
    expect(sorted.map((row) => row.passenger.boardingKey)).toEqual([
      "key-ana",
      "key-luis",
      "key-marta",
    ]);
    expect(sortStaffRows(view.rows, "seat")).toBe(view.rows);
  });
});

describe("estado de cuenta y contacto", () => {
  const [ana, luis, marta] = buildStaffShareView(parsedPayload()).rows;

  it("liquidado, anticipo cubierto o pendiente de anticipo", () => {
    expect(getStaffAccountState(ana.passenger)).toBe("DEPOSIT_COVERED");
    expect(getStaffAccountState(luis.passenger)).toBe("PENDING_DEPOSIT");
    expect(getStaffAccountState({ ...marta.passenger, bookingBalance: 0 })).toBe("PAID");
  });

  it("sin teléfono propio se contacta al titular", () => {
    expect(getStaffContactTarget(ana.passenger)).toEqual({
      phone: "+522281110000",
      isHolder: false,
    });
    expect(getStaffContactTarget(luis.passenger)).toEqual({
      phone: "+522281110000",
      isHolder: true,
    });
    expect(getStaffContactTarget({ ...luis.passenger, holderPhone: null })).toBeNull();
  });

  it("el mensaje de WhatsApp nombra agencia, tour, punto y hora", () => {
    const target = getStaffContactTarget(luis.passenger)!;
    const message = buildStaffContactMessage(luis, target, {
      agencyName: "Viajes Xalapa",
      tourTitle: "Zacatlán",
    });
    expect(message).toContain("Hola Ana Torres Ruiz");
    expect(message).toContain("equipo de Viajes Xalapa");
    expect(message).toContain("*Zacatlán*");
    expect(message).toContain("P2 · Plaza Cristal (6:30 AM)");
    expect(message).toContain("Preguntamos por Luis Pérez Soto");
  });
});

describe("toShortName", () => {
  it("primer nombre + inicial del primer apellido", () => {
    expect(toShortName("Ana Torres")).toBe("Ana T.");
    expect(toShortName("Ana Torres Ruiz")).toBe("Ana T.");
    expect(toShortName("María José Torres Ruiz")).toBe("María T.");
  });

  it("un solo nombre o anonimizado: tal cual", () => {
    expect(toShortName("Beto")).toBe("Beto");
    expect(toShortName("Pasajero Eliminado")).toBe("Pasajero Eliminado");
  });
});

describe("compareSeatLabels", () => {
  it("orden natural, con '07' junto a '7'", () => {
    expect(["10", "2", "07", "1", "7b"].sort(compareSeatLabels)).toEqual([
      "1",
      "2",
      "07",
      "7b",
      "10",
    ]);
  });
});
