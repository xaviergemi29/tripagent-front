import { formatPickupTime } from "@/shared/utils/tour-date.util";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BoardingPointDisplay {
  location: string;
  time: string | null;
}

/**
 * @description Punto de abordaje que se muestra al viajero: el configurado en el tour
 * (`boardingPointDetails`, resuelto por la API con la misma regla del manifiesto) o, si no
 * coincide con ninguno, el texto guardado. El formato guardado "ubicación (HH:mm)" se separa en
 * ubicación y hora. Nunca devuelve identificadores técnicos (UUID).
 * La usan el pase de abordaje (`PaidBookingView`), el Centro de Control y el comprobante PDF.
 */
export const resolveBoardingPointDisplay = (passenger: {
  boardingPoint?: string | null;
  boardingPointDetails?: { location: string; time: string | null } | null;
}): BoardingPointDisplay | null => {
  if (passenger.boardingPointDetails) return passenger.boardingPointDetails;
  const raw = passenger.boardingPoint?.trim();
  if (!raw || UUID_REGEX.test(raw)) return null;
  const withTime = raw.match(/^(.+?)\s*\((\d{1,2}:\d{2})\)$/);
  return withTime ? { location: withTime[1], time: withTime[2] } : { location: raw, time: null };
};

/**
 * @description Punto de abordaje en una línea, con la hora en 12 h: "Plaza Xalapa · 6:00 AM" (o
 * solo la ubicación si no tiene hora). `null` si no hay punto que mostrar.
 */
export const formatBoardingPointLabel = (
  passenger: Parameters<typeof resolveBoardingPointDisplay>[0],
): string | null => {
  const point = resolveBoardingPointDisplay(passenger);
  if (!point) return null;
  return point.time ? `${point.location} · ${formatPickupTime(point.time)}` : point.location;
};

/** Punto de abordaje configurado en un tour (`tour.boardingPoints[]`). */
export interface TourBoardingPointConfig {
  id?: string;
  location: string;
  time: string;
}

/**
 * @description Punto del tour que corresponde al valor guardado en un pasajero
 * (`booking_passengers.boardingPoint`). Espejo de `findBoardingPoint` de la API: reconoce el id, la
 * ubicación o "ubicación (hora)", sin distinguir mayúsculas. `null` si no coincide con ninguno.
 */
export const findTourBoardingPoint = <T extends TourBoardingPointConfig>(
  stored: string | null | undefined,
  points: readonly T[],
): T | null => {
  const normalized = stored?.trim().toLowerCase();
  if (!normalized) return null;
  return (
    points.find(
      (point) =>
        normalized === point.id?.trim().toLowerCase() ||
        normalized === point.location.trim().toLowerCase() ||
        normalized === `${point.location} (${point.time})`.trim().toLowerCase(),
    ) ?? null
  );
};
