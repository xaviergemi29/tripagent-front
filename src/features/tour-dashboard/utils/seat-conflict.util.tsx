import type { ReactNode } from "react";
import { isApiError } from "@/lib/api-error";
import type { ApiError } from "@/lib/api-client";
import { CONFLICT_CODE } from "@/shared/constants/domain.constants";

/** Tipo de choque al asignar un asiento sin `force` (OBS-039). */
export type SeatConflictType = "OCCUPIED" | "BLOCKED_FOR_STAFF";

/** Asiento al que se intentó sentar a alguien y que la API protegió. */
export interface SeatConflict {
  seatLabel: string;
  passengerId: string;
  targetPassengerName: string;
  conflictType: SeatConflictType;
  /** Solo con `OCCUPIED`: quien ya tiene el asiento. */
  occupantName?: string;
}

/** `true` si la API rechazó la asignación porque el asiento está ocupado o bloqueado para staff. */
export const isSeatConflictError = (error: unknown): boolean =>
  isApiError(error) &&
  error.status === 409 &&
  (error.code === CONFLICT_CODE.SEAT_ALREADY_OCCUPIED ||
    error.code === CONFLICT_CODE.SEAT_BLOCKED_FOR_STAFF);

/** Tipo de choque de un 409 de asiento. */
export const getSeatConflictType = (error: ApiError): SeatConflictType =>
  error.code === CONFLICT_CODE.SEAT_BLOCKED_FOR_STAFF ? "BLOCKED_FOR_STAFF" : "OCCUPIED";

/** Textos del diálogo de confirmación (español de México). */
export function getSeatConflictCopy(conflict: SeatConflict): {
  title: string;
  description: ReactNode;
  confirmText: string;
  successMessage: string;
} {
  const { seatLabel, targetPassengerName, occupantName = "otro pasajero" } = conflict;
  const name = (value: string) => <strong className="font-semibold text-slate-900">{value}</strong>;
  if (conflict.conflictType === "BLOCKED_FOR_STAFF") {
    return {
      title: `El asiento ${seatLabel} está reservado para staff`,
      description: (
        <>
          <span className="block">Este lugar está apartado para el equipo del viaje.</span>
          <span className="mt-2 block">
            Si lo asignas a {name(targetPassengerName)}, dejará de estar reservado para staff.
          </span>
        </>
      ),
      confirmText: "Usar este asiento",
      successMessage: `Asiento ${seatLabel} asignado a ${targetPassengerName} y liberado de staff.`,
    };
  }
  return {
    title: `El asiento ${seatLabel} ya está ocupado`,
    description: (
      <>
        <span className="block">Hace unos momentos se asignó a {name(occupantName)}.</span>
        <span className="mt-2 block">
          Si continúas, {name(occupantName)} regresará a la lista por acomodar y el lugar quedará
          para {name(targetPassengerName)}.
        </span>
      </>
    ),
    confirmText: "Reasignar asiento",
    successMessage: `Asiento ${seatLabel} asignado a ${targetPassengerName}. ${occupantName} volvió a la lista por acomodar.`,
  };
}
