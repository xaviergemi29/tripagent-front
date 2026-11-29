/**
 * Candado de capacidad tour ↔ vehículo (2026-11-29). Vista previa en el cliente de la regla que la
 * API aplica en `PATCH /tours/:id/vehicle` (la API manda; si difiere, responde 409
 * `VEHICLE_CAPACITY_INSUFFICIENT`).
 *
 * Una unidad alcanza si sus asientos de pasajero cubren el staff y los lugares ocupados (al menos 1
 * a la venta): `passengerSeats >= staffCapacity + max(occupiedSeats, 1)`. Si alcanza pero es más
 * chica que `maxCapacity`, la API baja `maxCapacity` al tamaño de la unidad (nunca lo sube).
 */
export type VehicleCapacityStatus = "OK" | "BLOCKED" | "ADJUSTS";

export type VehicleBlockReason = "STAFF_ONLY" | "COMMITTED";

export interface VehicleCapacityCheck {
  status: VehicleCapacityStatus;
  /** Solo con `BLOCKED`. */
  reason?: VehicleBlockReason;
  /** `staffCapacity + max(occupiedSeats, 1)`. */
  requiredSeats: number;
  /** Solo con `ADJUSTS`: la nueva capacidad total del tour (= asientos de la unidad). */
  newMaxCapacity?: number;
}

interface VehicleCapacityCheckInput {
  /** Asientos de pasajero de la unidad (el chofer no cuenta). */
  passengerSeats: number;
  /** Lugares apartados no cancelados (`metrics.occupancy.current`). */
  occupiedSeats: number;
  staffCapacity: number;
  /**
   * Capacidad total guardada del tour. Si el dashboard no la trae se deduce como vendible + staff
   * (`occupancy.max + staffCapacity`); ver `resolveTourMaxCapacity`.
   */
  maxCapacity: number;
}

export function getVehicleOptionCapacityCheck({
  passengerSeats,
  occupiedSeats,
  staffCapacity,
  maxCapacity,
}: VehicleCapacityCheckInput): VehicleCapacityCheck {
  const requiredSeats = staffCapacity + Math.max(occupiedSeats, 1);

  if (passengerSeats <= staffCapacity) {
    return { status: "BLOCKED", reason: "STAFF_ONLY", requiredSeats };
  }
  if (passengerSeats < requiredSeats) {
    return { status: "BLOCKED", reason: "COMMITTED", requiredSeats };
  }
  if (passengerSeats < maxCapacity) {
    return { status: "ADJUSTS", requiredSeats, newMaxCapacity: passengerSeats };
  }
  return { status: "OK", requiredSeats };
}

/** `maxCapacity` explícito del dashboard o, en respuestas anteriores, vendible + staff. */
export function resolveTourMaxCapacity(input: {
  maxCapacity?: number;
  sellableCapacity: number;
  staffCapacity: number;
}): number {
  return input.maxCapacity ?? input.sellableCapacity + input.staffCapacity;
}
