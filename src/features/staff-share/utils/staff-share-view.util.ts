import { parseVehicleLayout } from "@/features/vehicles/utils/vehicle-layout.util";
import { matchesSearch } from "@/shared/utils/search.util";
import { formatPickupTime } from "@/shared/utils/tour-date.util";
import type {
  StaffSharePassengerOutput,
  StaffSharePointOutput,
  StaffShareOutput,
} from "../schemas/staff-share.schema";

/** Nombre con el que la API anonimiza a un viajero eliminado (regla 25): no se abrevia. */
const ANONYMIZED_TRAVELER_NAME = "Pasajero Eliminado";

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Orden natural de etiquetas: "2" antes de "10"; "07" y "7" quedan juntos. */
export const compareSeatLabels = (a: string, b: string): number =>
  collator.compare(a, b) || a.localeCompare(b);

/**
 * "Ana Torres Ruiz" → "Ana T." (primer nombre + inicial del primer apellido). Con un solo nombre
 * o con el nombre anonimizado se deja tal cual. Con 4 o más palabras se asume nombre compuesto
 * ("María José Torres Ruiz" → "María T.").
 */
export const toShortName = (fullName: string): string => {
  const name = fullName.trim().replace(/\s+/g, " ");
  if (name === ANONYMIZED_TRAVELER_NAME) return name;
  const parts = name.split(" ");
  if (parts.length < 2) return name;
  const surname = parts.length >= 4 ? parts[2] : parts[1];
  return `${parts[0]} ${surname.charAt(0).toUpperCase()}.`;
};

export type StaffSeatStatus = "FREE" | "OCCUPIED" | "STAFF";

export interface StaffShareRow {
  passenger: StaffSharePassengerOutput;
  shortName: string;
  point: StaffSharePointOutput | null;
  /** Pasajeros de su reserva (titular + acompañantes), según `groupKey`. */
  groupSize: number;
}

export interface StaffShareSeat {
  label: string;
  status: StaffSeatStatus;
  row: StaffShareRow | null;
}

export interface StaffShareView {
  /** Todos los pasajeros: con asiento en orden natural y después los demás. */
  rows: StaffShareRow[];
  seatsByLabel: Map<string, StaffShareSeat>;
  /** Pasajeros con asiento, en orden natural de etiqueta. */
  seatedRows: StaffShareRow[];
  /** Pasajeros sin asiento asignado (al final de la lista). */
  unseatedRows: StaffShareRow[];
}

/**
 * Resuelve los datos del enlace para staff en lo que dibujan el croquis y la lista: asiento por
 * etiqueta (libre / ocupado / staff), filas con el punto de abordaje ya resuelto y el nombre corto.
 * Los asientos de staff del croquis y los bloqueados se tratan igual ("Staff").
 */
export const buildStaffShareView = (data: StaffShareOutput): StaffShareView => {
  const pointByCode = new Map(data.boardingPoints.map((point) => [point.code, point]));
  const groupSizes = new Map<string, number>();
  for (const { groupKey } of data.passengers) {
    groupSizes.set(groupKey, (groupSizes.get(groupKey) ?? 0) + 1);
  }
  const rows: StaffShareRow[] = data.passengers.map((passenger) => ({
    passenger,
    shortName: toShortName(passenger.fullName),
    point: passenger.boardingPointCode
      ? (pointByCode.get(passenger.boardingPointCode) ?? null)
      : null,
    groupSize: groupSizes.get(passenger.groupKey) ?? 1,
  }));

  const rowBySeat = new Map(
    rows.flatMap((row) =>
      row.passenger.seatLabel ? [[row.passenger.seatLabel, row] as const] : [],
    ),
  );
  const blocked = new Set(data.blockedSeats);

  const seatsByLabel = new Map<string, StaffShareSeat>();
  for (const layoutSeat of data.vehicle ? parseVehicleLayout(data.vehicle.layoutMap).seats : []) {
    const { label } = layoutSeat;
    const isStaff = blocked.has(label);
    const row = isStaff ? null : (rowBySeat.get(label) ?? null);
    seatsByLabel.set(label, {
      label,
      status: isStaff ? "STAFF" : row ? "OCCUPIED" : "FREE",
      row,
    });
  }

  const byNaturalSeat = (a: StaffShareRow, b: StaffShareRow) =>
    compareSeatLabels(a.passenger.seatLabel ?? "", b.passenger.seatLabel ?? "");

  const seatedRows = rows.filter((row) => row.passenger.seatLabel).sort(byNaturalSeat);
  const unseatedRows = rows
    .filter((row) => !row.passenger.seatLabel)
    .sort((a, b) => a.passenger.fullName.localeCompare(b.passenger.fullName, "es"));

  return { rows: [...seatedRows, ...unseatedRows], seatsByLabel, seatedRows, unseatedRows };
};

export interface StaffShareFilters {
  /** Código del punto ("P1") o `null` para todos. */
  pointCode: string | null;
  query: string;
}

/** Filtros globales (Pase de lista y Croquis): punto de abordaje y búsqueda por pasajero, titular o asiento. */
export const rowMatchesFilters = (row: StaffShareRow, filters: StaffShareFilters): boolean =>
  (filters.pointCode === null || row.passenger.boardingPointCode === filters.pointCode) &&
  matchesSearch(filters.query, {
    texts: [row.passenger.fullName, row.passenger.holderName, row.passenger.seatLabel],
  });

export const STAFF_LIST_ORDERS = ["seat", "group"] as const;
export type StaffListOrder = (typeof STAFF_LIST_ORDERS)[number];
export const STAFF_LIST_ORDER_LABELS: Record<StaffListOrder, string> = {
  seat: "Por asiento",
  group: "Por grupo",
};

/**
 * Orden de la lista. "Por asiento": el de `rows` (asientos en orden natural, luego sin asiento).
 * "Por grupo": reservas juntas, en el orden de su primer pasajero, con el titular primero.
 */
export const sortStaffRows = (rows: StaffShareRow[], order: StaffListOrder): StaffShareRow[] => {
  if (order === "seat") return rows;
  const groupOrder = new Map<string, number>();
  for (const row of rows) {
    if (!groupOrder.has(row.passenger.groupKey))
      groupOrder.set(row.passenger.groupKey, groupOrder.size);
  }
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        (groupOrder.get(a.row.passenger.groupKey) ?? 0) -
          (groupOrder.get(b.row.passenger.groupKey) ?? 0) ||
        Number(b.row.passenger.isTitular) - Number(a.row.passenger.isTitular) ||
        a.index - b.index,
    )
    .map(({ row }) => row);
};

export type StaffAccountState = "PAID" | "DEPOSIT_COVERED" | "PENDING_DEPOSIT";

/** Estado de cuenta de la reserva para el coordinador: la API manda el saldo y el derecho a asiento. */
export const getStaffAccountState = (passenger: StaffSharePassengerOutput): StaffAccountState =>
  passenger.bookingBalance <= 0
    ? "PAID"
    : passenger.seatRightStatus === "CONFIRMED"
      ? "DEPOSIT_COVERED"
      : "PENDING_DEPOSIT";

export interface StaffContactTarget {
  phone: string;
  /** El número es el del titular (el pasajero no tiene uno propio). */
  isHolder: boolean;
}

/** A quién llamar: el pasajero y, sin número propio, el titular de su reserva. */
export const getStaffContactTarget = (
  passenger: StaffSharePassengerOutput,
): StaffContactTarget | null => {
  if (passenger.phone) return { phone: passenger.phone, isHolder: false };
  if (passenger.holderPhone) return { phone: passenger.holderPhone, isHolder: true };
  return null;
};

/** Mensaje de WhatsApp del coordinador a un pasajero que no llega al punto de abordaje. */
export const buildStaffContactMessage = (
  row: StaffShareRow,
  target: StaffContactTarget,
  { agencyName, tourTitle }: { agencyName: string; tourTitle: string },
): string => {
  const { passenger, point } = row;
  const greetingName = target.isHolder
    ? passenger.holderName || passenger.fullName
    : passenger.fullName;
  const pointText = point
    ? `${point.code} · ${point.location}${point.time ? ` (${formatPickupTime(point.time)})` : ""}`
    : "de abordaje";
  const base = `Hola ${greetingName}, te escribimos del equipo de ${agencyName} respecto a tu viaje *${tourTitle}*. Ya estamos en el punto de abordaje ${pointText}, ¿vienes en camino?`;
  return target.isHolder ? `${base} Preguntamos por ${passenger.fullName}.` : base;
};
