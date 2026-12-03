import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { invalidateBookingChange } from "../invalidate-booking-change";
import {
  LODGING_KEYS,
  STAFF_SHARE_KEYS,
  TOUR_DASHBOARD_KEYS,
  TOUR_KEYS,
  TOUR_SEAT_KEYS,
  TRAVELER_KEYS,
} from "../query-keys";

const TOUR_ID = "tour-1";

const invalidatedKeys = (tourId?: string) => {
  const queryClient = new QueryClient();
  const spy = vi.spyOn(queryClient, "invalidateQueries");
  invalidateBookingChange(queryClient, tourId);
  return spy.mock.calls.map(([filters]) => filters?.queryKey);
};

describe("invalidateBookingChange", () => {
  it("refresca Centro de Control, croquis, Viajeros, Hospedaje y la lista del coordinador", () => {
    expect(invalidatedKeys(TOUR_ID)).toEqual([
      TOUR_DASHBOARD_KEYS.detail(TOUR_ID),
      TOUR_KEYS.all,
      TRAVELER_KEYS.all,
      LODGING_KEYS.detail(TOUR_ID),
      STAFF_SHARE_KEYS.all,
    ]);
  });

  it("el croquis (asientos) cuelga de TOUR_KEYS.all y la vista del coordinador de STAFF_SHARE_KEYS.all", () => {
    expect(TOUR_SEAT_KEYS.byTour(TOUR_ID).slice(0, TOUR_KEYS.all.length)).toEqual([
      ...TOUR_KEYS.all,
    ]);
    expect(STAFF_SHARE_KEYS.byToken("abc").slice(0, 1)).toEqual([...STAFF_SHARE_KEYS.all]);
  });

  it("sin tour conocido invalida todos los dashboards y hospedajes", () => {
    const keys = invalidatedKeys();
    expect(keys).toContainEqual(TOUR_DASHBOARD_KEYS.all);
    expect(keys).toContainEqual(LODGING_KEYS.all);
  });
});
