import { beforeEach, describe, expect, it } from "vitest";
import {
  clearStaffAccess,
  parseStaffAccess,
  readStaffAccessSnapshot,
  saveStaffAccess,
} from "../utils/staff-access-storage.util";

const FUTURE = "2099-01-01T00:00:00.000Z";

beforeEach(() => localStorage.clear());

describe("staff-access-storage", () => {
  it("guarda por token del enlace y lo lee mientras vigente", () => {
    saveStaffAccess("tok", { staffAccessToken: "a", expiresAt: FUTURE });
    expect(localStorage.getItem("tripagent_staff_tok")).toContain('"staffAccessToken":"a"');
    expect(parseStaffAccess(readStaffAccessSnapshot("tok"))?.staffAccessToken).toBe("a");
    expect(readStaffAccessSnapshot("otro")).toBeNull(); // otro enlace: otro PIN
  });

  it("descarta lo vencido o dañado", () => {
    localStorage.setItem(
      "tripagent_staff_tok",
      JSON.stringify({ staffAccessToken: "a", expiresAt: "2020-01-01T00:00:00.000Z" }),
    );
    expect(readStaffAccessSnapshot("tok")).toBeNull();
    expect(localStorage.getItem("tripagent_staff_tok")).toBeNull();
    localStorage.setItem("tripagent_staff_tok", "{roto");
    expect(readStaffAccessSnapshot("tok")).toBeNull();
  });

  it("clearStaffAccess borra el acceso", () => {
    saveStaffAccess("tok", { staffAccessToken: "a", expiresAt: FUTURE });
    clearStaffAccess("tok");
    expect(readStaffAccessSnapshot("tok")).toBeNull();
  });
});
