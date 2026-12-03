import type { TourMetrics } from "../schemas/tour-dashboard.schema";

/**
 * Presentación de los KPI "Ocupación & cupos" y "Asignación de asientos" del Centro de Control.
 * Única implementación para escritorio (`TourDashboardHeader`) y celular (`MobileKpiCards`). Los
 * números (ocupados, capacidad vendible, asignados) los calcula la API; aquí solo se derivan los
 * textos, el color y se evitan cifras negativas.
 */

/** Tono del porcentaje y de la barra: 0–70 % índigo, 71–99 % esmeralda, 100 % o más rojo. */
export type OccupancyTone = "indigo" | "emerald" | "red";

/** Estado del texto inferior del KPI de ocupación. */
export type OccupancyStatus = "NO_CAPACITY" | "OVERBOOKED" | "FULL" | "AVAILABLE";

export interface OccupancyKpi {
  occupiedSeats: number;
  sellableCapacity: number;
  /** Lugares libres para vender (nunca negativo). */
  availableSeats: number;
  /** Lugares vendidos por encima de la capacidad vendible (nunca negativo). */
  overbookedSeats: number;
  /** Porcentaje real (puede pasar de 100). */
  percentage: number;
  /** Ancho de la barra, con tope en 100. */
  barPercentage: number;
  tone: OccupancyTone;
  status: OccupancyStatus;
  /** Texto inferior (sin emojis, con concordancia singular/plural). */
  message: string;
}

const plural = (count: number, singular: string, pluralForm: string): string =>
  count === 1 ? singular : pluralForm;

export function getOccupancyTone(percentage: number): OccupancyTone {
  if (percentage >= 100) return "red";
  if (percentage > 70) return "emerald";
  return "indigo";
}

export function getOccupancyKpi(occupancy: TourMetrics["occupancy"]): OccupancyKpi {
  const occupiedSeats = Math.max(0, occupancy.current);
  const sellableCapacity = Math.max(0, occupancy.max);
  const availableSeats = Math.max(0, sellableCapacity - occupiedSeats);
  const overbookedSeats = Math.max(0, occupiedSeats - sellableCapacity);
  const percentage =
    sellableCapacity > 0 ? Math.round((occupiedSeats / sellableCapacity) * 100) : 0;

  let status: OccupancyStatus;
  let message: string;
  if (sellableCapacity === 0) {
    status = "NO_CAPACITY";
    message = "Asigna un vehículo para fijar cupo";
  } else if (overbookedSeats > 0) {
    status = "OVERBOOKED";
    message = `Cupo completo · ${overbookedSeats} ${plural(
      overbookedSeats,
      "lugar excedido",
      "lugares excedidos",
    )}`;
  } else if (availableSeats === 0) {
    status = "FULL";
    message = "Cupo completo (100 % vendido)";
  } else {
    status = "AVAILABLE";
    message = `${availableSeats} ${plural(
      availableSeats,
      "lugar libre para vender",
      "lugares libres para vender",
    )}`;
  }

  return {
    occupiedSeats,
    sellableCapacity,
    availableSeats,
    overbookedSeats,
    percentage,
    barPercentage: Math.min(100, percentage),
    tone: getOccupancyTone(percentage),
    status,
    message,
  };
}

export interface SeatAssignmentKpi {
  assigned: number;
  total: number;
  pending: number;
  isComplete: boolean;
  /** "100 % asignados" / "Falta 1 por asignar" / "Faltan N por asignar". */
  statusMessage: string;
  /** "Asignados: X de N pasajeros" (sin el número en negritas). */
  totalLabel: string;
}

export function getSeatAssignmentKpi(
  logistics: Pick<TourMetrics["logistics"], "assigned" | "total" | "unassigned">,
): SeatAssignmentKpi {
  const pending = Math.max(0, logistics.unassigned);
  const total = Math.max(0, logistics.total);
  const assigned = Math.max(0, logistics.assigned);
  const statusMessage =
    pending === 0
      ? "100 % asignados"
      : pending === 1
        ? "Falta 1 por asignar"
        : `Faltan ${pending} por asignar`;

  return {
    assigned,
    total,
    pending,
    isComplete: pending === 0,
    statusMessage,
    totalLabel: plural(total, "pasajero", "pasajeros"),
  };
}
