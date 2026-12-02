/**
 * 409 `STAFF_ALLOCATIONS_EXCEED_CAPACITY` de `PATCH /tours/:id`: al bajar `staffCapacity` sobran
 * asientos de staff en el croquis y/o camas de staff en uno o más hoteles. Se libera todo en el
 * mismo guardado con `releaseStaffSeats` y `releaseStaffLodgingSlots`.
 */
export interface StaffBedRef {
  roomId: string;
  slotIndex: number;
  roomLabel: string;
  bedLabel: string;
}

export interface StaffSeatsExcess {
  assignedCount: number;
  requiredCount: number;
  releasableSeatLabels: string[];
}

export interface StaffHotelExcess {
  hotelId: string;
  hotelName: string;
  assignedCount: number;
  requiredCount: number;
  beds: StaffBedRef[];
}

export interface StaffAllocationsConflict {
  requestedStaffCapacity: number;
  /** `null` si en el croquis no sobra nada. */
  seats: StaffSeatsExcess | null;
  hotels: StaffHotelExcess[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isInt = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function parseSeats(value: unknown): StaffSeatsExcess | null {
  if (!isRecord(value) || !isInt(value.assignedCount) || !isInt(value.requiredCount)) return null;
  const labels = Array.isArray(value.releasableSeatLabels) ? value.releasableSeatLabels : [];
  return {
    assignedCount: value.assignedCount,
    requiredCount: value.requiredCount,
    releasableSeatLabels: labels.filter((label): label is string => typeof label === "string"),
  };
}

function parseBed(value: unknown): StaffBedRef | null {
  if (
    !isRecord(value) ||
    typeof value.roomId !== "string" ||
    !isInt(value.slotIndex) ||
    typeof value.roomLabel !== "string" ||
    typeof value.bedLabel !== "string"
  ) {
    return null;
  }
  return {
    roomId: value.roomId,
    slotIndex: value.slotIndex,
    roomLabel: value.roomLabel,
    bedLabel: value.bedLabel,
  };
}

function parseHotel(value: unknown): StaffHotelExcess | null {
  if (
    !isRecord(value) ||
    typeof value.hotelId !== "string" ||
    typeof value.hotelName !== "string" ||
    !isInt(value.assignedCount) ||
    !isInt(value.requiredCount)
  ) {
    return null;
  }
  const beds = Array.isArray(value.beds) ? value.beds : [];
  return {
    hotelId: value.hotelId,
    hotelName: value.hotelName,
    assignedCount: value.assignedCount,
    requiredCount: value.requiredCount,
    beds: beds.map(parseBed).filter((bed): bed is StaffBedRef => bed !== null),
  };
}

/** Cuerpo del 409 → `StaffAllocationsConflict`; `undefined` si no trae la forma esperada. */
export function parseStaffAllocations(body: unknown): StaffAllocationsConflict | undefined {
  if (!isRecord(body) || !isInt(body.requestedStaffCapacity)) return undefined;
  const hotels = Array.isArray(body.hotels) ? body.hotels : [];
  return {
    requestedStaffCapacity: body.requestedStaffCapacity,
    seats: parseSeats(body.seats),
    hotels: hotels.map(parseHotel).filter((hotel): hotel is StaffHotelExcess => hotel !== null),
  };
}
