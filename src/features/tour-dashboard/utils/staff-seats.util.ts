import type { SeatInfo } from "../hooks/useTourSeats";
import type { LayoutMap } from "@/features/vehicles/schemas/vehicle.schema";
import { parseVehicleLayout } from "@/features/vehicles/utils/vehicle-layout.util";

export interface StaffSeatSummary {
  /** Asientos bloqueados para staff (`tour_blocked_seats`); el croquis ya no trae asientos de staff. */
  blockedLabels: string[];
  assigned: number;
  capacity: number;
  remaining: number;
  canBlockMore: boolean;
  /** Asientos sin pasajero ni bloqueo (candidatos para staff). */
  freeSeatLabels: string[];
}

/** "Staff asignado: X de Y" (regla 8): la API valida el mismo tope al bloquear (409). */
export function getStaffSeatSummary(
  layoutMap: LayoutMap,
  seats: ReadonlyArray<Pick<SeatInfo, "seatLabel" | "status">>,
  staffCapacity: number,
): StaffSeatSummary {
  const blockedLabels = [
    ...new Set(seats.filter((seat) => seat.status === "BLOCKED").map((seat) => seat.seatLabel)),
  ];
  const taken = new Set(
    seats.filter((seat) => seat.status !== "AVAILABLE").map((seat) => seat.seatLabel),
  );
  return {
    blockedLabels,
    assigned: blockedLabels.length,
    capacity: staffCapacity,
    remaining: Math.max(0, staffCapacity - blockedLabels.length),
    canBlockMore: blockedLabels.length < staffCapacity,
    freeSeatLabels: parseVehicleLayout(layoutMap)
      .seats.filter((seat) => !taken.has(seat.label))
      .map((seat) => seat.label),
  };
}
