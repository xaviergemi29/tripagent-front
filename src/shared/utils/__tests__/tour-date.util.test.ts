import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatBirthdateAndAge,
  formatForDateInput,
  formatInstantTime,
  formatLocalDate,
  formatMexicoDateTime,
  formatPickupTime,
  formatShortDateTime,
  formatSpanishLongDate,
  formatTourDateTime,
  getEarliestBoardingTime,
  getPassengerTypeAgeHint,
  getTodayInMexico,
  getTodayIsoString,
  parseDateOnly,
} from "../tour-date.util";

// Las fechas del tour son `date` (YYYY-MM-DD): se formatean sin pasar por la zona horaria local,
// para que "2026-11-14" nunca se muestre como el 13 en America/Mexico_City.

describe("formatForDateInput", () => {
  it("recorta un ISO a YYYY-MM-DD sin mover el día", () => {
    expect(formatForDateInput("2026-11-14")).toBe("2026-11-14");
    expect(formatForDateInput("2026-11-14T23:30:00.000Z")).toBe("2026-11-14");
  });

  it("acepta un Date y devuelve vacío con nulos o fechas inválidas", () => {
    expect(formatForDateInput(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(formatForDateInput(null)).toBe("");
    expect(formatForDateInput(undefined)).toBe("");
    expect(formatForDateInput("no es fecha")).toBe("");
  });
});

describe("formatSpanishLongDate", () => {
  it("formatea en español con mayúscula inicial y sin desfase de zona horaria", () => {
    expect(formatSpanishLongDate("2026-11-14")).toBe("Sábado, 14 de noviembre");
    expect(formatSpanishLongDate("2026-01-01")).toBe("Jueves, 1 de enero");
  });

  it("devuelve vacío sin fecha y el texto original si no es YYYY-MM-DD", () => {
    expect(formatSpanishLongDate(null)).toBe("");
    expect(formatSpanishLongDate("")).toBe("");
    expect(formatSpanishLongDate("pendiente")).toBe("pendiente");
  });
});

describe("formatLocalDate", () => {
  it("formato corto con mayúscula inicial y el día correcto", () => {
    const formatted = formatLocalDate("2026-11-14");
    expect(formatted).toMatch(/^Sáb/);
    expect(formatted).toContain("14");
    expect(formatted.toLowerCase()).toContain("nov");
  });

  it("tolera vacío y valores no válidos", () => {
    expect(formatLocalDate("")).toBe("");
    expect(formatLocalDate("abc")).toBe("abc");
  });
});

describe("formatPickupTime", () => {
  it.each([
    ["00:00", "12:00 AM"],
    ["00:15", "12:15 AM"],
    ["06:00", "6:00 AM"],
    ["08:05", "8:05 AM"],
    ["12:00", "12:00 PM"],
    ["12:30", "12:30 PM"],
    ["15:30", "3:30 PM"],
    ["18:00", "6:00 PM"],
    ["23:59", "11:59 PM"],
    ["9", "9:00 AM"],
    ["06:00:00", "6:00 AM"],
  ])("%s → %s", (input, expected) => {
    expect(formatPickupTime(input)).toBe(expected);
  });

  it("normaliza una hora que ya trae AM/PM", () => {
    expect(formatPickupTime("7:00 am")).toBe("7:00 AM");
    expect(formatPickupTime("06:30 PM")).toBe("6:30 PM");
    expect(formatPickupTime("12:00 a.m.")).toBe("12:00 AM");
  });

  it("vacía o inválida → --:--", () => {
    expect(formatPickupTime(null)).toBe("--:--");
    expect(formatPickupTime(undefined)).toBe("--:--");
    expect(formatPickupTime("")).toBe("--:--");
    expect(formatPickupTime("   ")).toBe("--:--");
    expect(formatPickupTime("xx")).toBe("--:--");
    expect(formatPickupTime("24:00")).toBe("--:--");
    expect(formatPickupTime("10:75")).toBe("--:--");
    expect(formatPickupTime("13:00 PM")).toBe("--:--");
  });
});

describe("formatInstantTime / formatMexicoDateTime / formatShortDateTime", () => {
  it("lee la hora del instante en CDMX con formato de 12 h", () => {
    expect(formatInstantTime("2026-11-25T18:30:00.000Z", "America/Mexico_City")).toBe("12:30 PM");
    expect(formatInstantTime("2026-11-25T06:00:00.000Z", "America/Mexico_City")).toBe("12:00 AM");
    expect(formatInstantTime("2026-11-26T00:05:00.000Z", "America/Mexico_City")).toBe("6:05 PM");
    expect(formatInstantTime("no-es-fecha")).toBe("");
  });

  it("fecha larga en CDMX + hora de 12 h", () => {
    expect(formatMexicoDateTime("2026-11-25T18:30:00.000Z")).toBe(
      "25 de noviembre de 2026, 12:30 PM",
    );
    expect(formatMexicoDateTime("x")).toBe("");
  });

  it("fecha corta + hora de 12 h, sin p.m. ni horas de 24", () => {
    const formatted = formatShortDateTime("2026-11-25T18:30:00.000Z");
    expect(formatted).toMatch(/, \d{1,2}:\d{2} [AP]M$/);
    expect(formatted).not.toMatch(/[ap]\.\s?m\./);
    expect(formatShortDateTime("")).toBe("");
    expect(formatShortDateTime("x")).toBe("");
  });
});

describe("formatTourDateTime", () => {
  it("usa la hora más temprana aunque los puntos se hayan capturado en desorden", () => {
    const points = [{ time: "07:00" }, { time: "" }, { time: "06:00" }];
    expect(formatTourDateTime("2026-11-14", points)).toBe("Sábado, 14 de noviembre • 6:00 AM");
    expect(points.map((p) => p.time)).toEqual(["07:00", "", "06:00"]); // no reordena
    expect(getEarliestBoardingTime(points)).toBe("06:00");
    expect(getEarliestBoardingTime([])).toBeNull();
  });

  it("agrega la hora del primer punto de abordaje", () => {
    expect(formatTourDateTime("2026-11-14", [{ time: "06:30" }, { time: "08:00" }])).toBe(
      "Sábado, 14 de noviembre • 6:30 AM",
    );
  });

  it("sin puntos de abordaje (o sin hora) muestra solo la fecha", () => {
    expect(formatTourDateTime("2026-11-14", [])).toBe("Sábado, 14 de noviembre");
    expect(formatTourDateTime("2026-11-14", [{ time: null }])).toBe("Sábado, 14 de noviembre");
    expect(formatTourDateTime(null)).toBe("");
  });
});

describe("Fechas relativas a hoy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 14, 12, 0, 0)); // 14 nov 2026, mediodía
  });
  afterEach(() => vi.useRealTimers());

  it("getTodayIsoString devuelve la fecha de hoy en YYYY-MM-DD", () => {
    expect(getTodayIsoString()).toBe("2026-11-14");
  });

  it("formatBirthdateAndAge calcula la edad y marca a los menores", () => {
    expect(formatBirthdateAndAge("1990-06-01")).toMatchObject({ age: 36, isMinor: false });
    // Cumple 18 mañana: todavía es menor.
    expect(formatBirthdateAndAge("2008-11-15T12:00:00")).toMatchObject({ age: 17, isMinor: true });
    expect(formatBirthdateAndAge("2008-11-14T12:00:00")).toMatchObject({ age: 18, isMinor: false });
  });

  it("formatBirthdateAndAge devuelve null con fechas vacías o inválidas", () => {
    expect(formatBirthdateAndAge(null)).toBeNull();
    expect(formatBirthdateAndAge("no es fecha")).toBeNull();
  });
});

// Fechas sin hora en CDMX (UTC-6): `new Date("YYYY-MM-DD")` las tomaba en UTC y las corría un día.
describe("fechas sin hora en la zona horaria de CDMX", () => {
  beforeEach(() => vi.stubEnv("TZ", "America/Mexico_City"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("parseDateOnly conserva el día; con hora interpreta el instante", () => {
    const d = parseDateOnly("1990-05-29");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([1990, 4, 29]);
    expect(parseDateOnly("2026-11-16T12:00:00Z").toISOString()).toBe("2026-11-16T12:00:00.000Z");
  });

  it("formatBirthdateAndAge muestra el día guardado y cumple años ese día, no el anterior", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 28, 20, 0)); // 28 de mayo, 20:00 en CDMX
    const eve = formatBirthdateAndAge("2008-05-29");
    expect(eve?.formattedDate).toMatch(/^29 may/);
    expect(eve).toMatchObject({ age: 17, isMinor: true });

    vi.setSystemTime(new Date(2026, 4, 29, 8, 0));
    expect(formatBirthdateAndAge("2008-05-29")).toMatchObject({ age: 18, isMinor: false });
  });

  it("getTodayIsoString usa la fecha local: a las 20:00 sigue siendo hoy, no mañana (UTC)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 16, 20, 0)); // 16 nov 20:00 CDMX = 17 nov 02:00 UTC
    expect(getTodayIsoString()).toBe("2026-11-16");
  });
});

describe("getPassengerTypeAgeHint (aviso, no bloquea; 2026-11-17)", () => {
  beforeEach(() => vi.stubEnv("TZ", "America/Mexico_City"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("avisa a un 'Adulto' menor de 18 y a un 'Niño' de 18 o más; nada si coinciden", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, 10, 0));
    expect(getPassengerTypeAgeHint("ADULT", "2020-01-10")).toMatch(/6 años.*Niño/);
    expect(getPassengerTypeAgeHint("CHILD", "1990-05-29")).toMatch(/36 años.*Adulto/);
    expect(getPassengerTypeAgeHint("ADULT", "1990-05-29")).toBeNull();
    expect(getPassengerTypeAgeHint("CHILD", "2015-03-10")).toBeNull();
    expect(getPassengerTypeAgeHint("ADULT", "")).toBeNull();
  });

  it("getTodayInMexico usa la fecha de CDMX, no la UTC", () => {
    // 17 nov 02:00 UTC = 16 nov 20:00 en CDMX.
    expect(getTodayInMexico(new Date("2026-11-17T02:00:00Z"))).toBe("2026-11-16");
  });
});
