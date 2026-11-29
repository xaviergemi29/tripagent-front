import type { FlattenedPassenger } from "../schemas/tour-dashboard.schema";
import { PASSENGER_ROLE } from "@/shared/constants/domain.constants";

/**
 * Tono del indicador de grupo: el mismo `bookingId` da el mismo color en Asientos y en Hospedaje.
 * Clases literales (Tailwind no detecta clases armadas en tiempo de ejecución).
 */
const GROUP_TONES = [
  { marker: "bg-indigo-100 text-indigo-700 ring-indigo-200", accent: "bg-indigo-500" },
  { marker: "bg-emerald-100 text-emerald-700 ring-emerald-200", accent: "bg-emerald-500" },
  { marker: "bg-amber-100 text-amber-800 ring-amber-200", accent: "bg-amber-500" },
  { marker: "bg-sky-100 text-sky-700 ring-sky-200", accent: "bg-sky-500" },
  { marker: "bg-rose-100 text-rose-700 ring-rose-200", accent: "bg-rose-500" },
  { marker: "bg-violet-100 text-violet-700 ring-violet-200", accent: "bg-violet-500" },
  { marker: "bg-teal-100 text-teal-700 ring-teal-200", accent: "bg-teal-500" },
  { marker: "bg-orange-100 text-orange-700 ring-orange-200", accent: "bg-orange-500" },
] as const;

export type BookingGroupTone = (typeof GROUP_TONES)[number];

export function getBookingGroupTone(bookingId: string): BookingGroupTone {
  let hash = 0;
  for (let index = 0; index < bookingId.length; index += 1) {
    hash = (hash * 31 + bookingId.charCodeAt(index)) >>> 0;
  }
  return GROUP_TONES[hash % GROUP_TONES.length];
}

/** Inicial del titular (la letra del indicador de grupo). */
export const getHolderInitial = (holderName: string): string =>
  holderName.trim().charAt(0).toLocaleUpperCase("es-MX") || "?";

export interface SeatPassengerGroup {
  bookingId: string;
  holderName: string;
  /** Titular primero; después los acompañantes en el orden del dashboard. */
  passengers: FlattenedPassenger[];
  seatedCount: number;
}

/**
 * Pasajeros con derecho a asiento agrupados por reserva. Primero las reservas con alguien sin
 * asiento (lo que falta por hacer) y después las completas; dentro de cada bloque, el orden del
 * dashboard.
 */
export function groupSeatPassengers(passengers: FlattenedPassenger[]): SeatPassengerGroup[] {
  const byBooking = new Map<string, FlattenedPassenger[]>();
  for (const passenger of passengers) {
    byBooking.set(passenger.bookingId, [...(byBooking.get(passenger.bookingId) ?? []), passenger]);
  }
  const groups = [...byBooking].map(([bookingId, members]) => {
    const ordered = [
      ...members.filter((member) => member.role === PASSENGER_ROLE.TITULAR),
      ...members.filter((member) => member.role !== PASSENGER_ROLE.TITULAR),
    ];
    return {
      bookingId,
      holderName: ordered[0].fullName,
      passengers: ordered,
      seatedCount: ordered.filter((member) => member.seatNumber).length,
    };
  });
  return [
    ...groups.filter((group) => group.seatedCount < group.passengers.length),
    ...groups.filter((group) => group.seatedCount === group.passengers.length),
  ];
}
