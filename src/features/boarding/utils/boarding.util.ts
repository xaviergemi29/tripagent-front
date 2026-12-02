import { TOUR_TEMPORAL_STATUS } from "@/shared/constants/domain.constants";
import { getBedsCapacity, getRoomKindName } from "@/shared/utils/lodging-beds.util";
import type { BoardingRoomOutput } from "../schemas/boarding.schema";

export const BOARDING_FILTERS = ["missing", "boarded", "all"] as const;
export type BoardingFilter = (typeof BOARDING_FILTERS)[number];

export const BOARDING_FILTER_LABELS: Record<BoardingFilter, string> = {
  missing: "Faltan",
  boarded: "Abordados",
  all: "Todos",
};

/** Cada cuánto se vuelve a pedir la lista con la pestaña visible (dos personas pasando lista). */
export const BOARDING_REFETCH_MS = 15_000;

/** "Faltan" en un tour EN CURSO (al pie del autobús); "Todos" antes de la salida o al consultar. */
export const getDefaultBoardingFilter = (temporalStatus: string): BoardingFilter =>
  temporalStatus === TOUR_TEMPORAL_STATUS.IN_PROGRESS ? "missing" : "all";

/**
 * Habitación para mostrar: "Hab. 102" con número o "Doble · 2 individuales #2" sin él. Con más de un hotel en
 * el tour se agrega el nombre del hotel.
 */
export const formatBoardingRoom = (room: BoardingRoomOutput, withHotel: boolean): string => {
  // Datos anteriores sin camas: solo "Habitación #n".
  const typeName = getBedsCapacity(room) > 0 ? getRoomKindName(room) : "Habitación";
  const label = room.roomNumber ? `Hab. ${room.roomNumber}` : `${typeName} #${room.typeIndex}`;
  return withHotel && room.hotelName ? `${label} · ${room.hotelName}` : label;
};

/** Copia optimista: marca o desmarca un renglón sin esperar a la API. */
export const applyBoardingChange = <T extends { boardedAt: string | null }>(
  passengers: T[],
  matches: (passenger: T) => boolean,
  boarded: boolean,
  now: Date = new Date(),
): T[] =>
  passengers.map((passenger) =>
    matches(passenger)
      ? { ...passenger, boardedAt: boarded ? now.toISOString() : null }
      : passenger,
  );
