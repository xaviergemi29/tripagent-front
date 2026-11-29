"use client";

import { ShieldCheck, ShieldPlus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { LayoutMap } from "@/features/vehicles/schemas/vehicle.schema";
import { useTourSeats, useUpdateSeat } from "../../hooks/useTourSeats";
import { getStaffSeatSummary } from "../../utils/staff-seats.util";

interface StaffSeatsSectionProps {
  tourId: string;
  layoutMap: LayoutMap;
  staffCapacity: number;
  /** Modo Auditoría: solo se consulta. */
  readOnly?: boolean;
  /** Modo "elegir asiento para staff" (compartido con el croquis). */
  isPicking: boolean;
  onPickingChange?: (isPicking: boolean) => void;
  /** "touch": celular (botones de 44 px). */
  density?: "compact" | "touch";
}

/**
 * Staff en la lista de Asientos: "Staff asignado: X de Y", bloqueos con "Liberar" y "Asignar asiento a staff" (modo de selección en el croquis o selector de libres). Sin
 * contrato nuevo: bloquea con `PATCH /seats/:tourId/seats/:seatLabel` (la API valida el tope, 409).
 */
export function StaffSeatsSection({
  tourId,
  layoutMap,
  staffCapacity,
  readOnly = false,
  isPicking,
  onPickingChange,
  density = "compact",
}: StaffSeatsSectionProps) {
  const { data: seats, isError } = useTourSeats(tourId);
  const { mutate: updateSeat } = useUpdateSeat(tourId);
  const isTouch = density === "touch";

  if (!seats) {
    return (
      <section
        aria-label="Staff"
        aria-busy={!isError}
        className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500"
      >
        {isError ? "No se pudieron cargar los asientos de staff." : "Cargando staff…"}
      </section>
    );
  }

  const summary = getStaffSeatSummary(layoutMap, seats, staffCapacity);
  const canEdit = !readOnly && Boolean(onPickingChange);

  const blockSeat = (seatLabel: string): void => {
    updateSeat(
      { seatLabel, status: "BLOCKED", passengerId: null },
      { onSuccess: () => toast.success(`Asiento ${seatLabel} reservado para staff.`) },
    );
    onPickingChange?.(false);
  };

  const releaseSeat = (seatLabel: string): void => {
    updateSeat(
      { seatLabel, status: "AVAILABLE", passengerId: null },
      { onSuccess: () => toast.success(`Asiento ${seatLabel} liberado para pasajeros.`) },
    );
  };

  const statusLabel =
    summary.capacity === 0
      ? "Sin cupo"
      : summary.canBlockMore
        ? `Faltan ${summary.remaining}`
        : "Completo";

  return (
    <section
      aria-label="Staff"
      className={cn(
        "rounded-xl border bg-white",
        isPicking ? "border-red-300 ring-1 ring-red-300" : "border-slate-200",
        isTouch ? "p-3.5" : "p-3",
      )}
    >
      <header className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-500">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900">Staff</h3>
          <p className="text-xs text-slate-600">
            Staff asignado:{" "}
            <strong className="text-slate-900">
              {summary.assigned} de {summary.capacity}
            </strong>
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
            summary.capacity === 0
              ? "bg-slate-100 text-slate-600"
              : summary.canBlockMore
                ? "bg-amber-50 text-amber-700"
                : "bg-emerald-50 text-emerald-700",
          )}
        >
          {statusLabel}
        </span>
      </header>

      {summary.blockedLabels.length > 0 && (
        <ul aria-label="Asientos de staff" className="mt-3 flex flex-wrap gap-1.5">
          {summary.blockedLabels.map((label) => (
            <li
              key={`blocked-${label}`}
              className={cn(
                "inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 pl-2 text-xs font-semibold text-red-700",
                !canEdit && "pr-2",
              )}
            >
              Asiento {label}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => releaseSeat(label)}
                  aria-label={`Liberar asiento ${label} de staff`}
                  className={cn(
                    "flex items-center justify-center rounded-md text-red-500 hover:bg-red-100",
                    isTouch ? "h-8 w-9" : "h-7 w-7",
                  )}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit &&
        (isPicking ? (
          <div className="mt-3 space-y-2">
            <p role="status" className="text-xs font-medium text-red-700">
              Toca un asiento libre en el croquis o elige uno aquí:
            </p>
            {summary.freeSeatLabels.length === 0 ? (
              <p className="text-xs text-slate-500">No quedan asientos libres en el vehículo.</p>
            ) : (
              <ul
                aria-label="Asientos libres para staff"
                className="grid max-h-40 grid-cols-5 gap-1.5 overflow-y-auto sm:grid-cols-6"
              >
                {summary.freeSeatLabels.map((label) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => blockSeat(label)}
                      aria-label={`Reservar asiento ${label} para staff`}
                      className={cn(
                        "flex w-full items-center justify-center rounded-lg border border-dashed border-red-300 bg-white text-xs font-bold text-slate-700 hover:bg-red-50",
                        isTouch ? "h-11" : "h-9",
                      )}
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => onPickingChange?.(false)}
              className={cn(
                "w-full rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50",
                isTouch ? "h-11" : "h-9",
              )}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-1.5">
            <button
              type="button"
              onClick={() => onPickingChange?.(true)}
              disabled={!summary.canBlockMore}
              className={cn(
                "flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400",
                isTouch ? "h-11" : "h-9",
              )}
            >
              <ShieldPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Asignar asiento a staff
            </button>
            {!summary.canBlockMore && (
              <p className="text-[11px] leading-snug text-slate-500">
                {summary.capacity === 0
                  ? "Este tour no tiene lugares de staff. Auméntalos al editar el tour."
                  : `${summary.capacity === 1 ? "Ya está ocupado el lugar" : `Ya están ocupados los ${summary.capacity} lugares`} de staff del tour. Libera uno o aumenta el cupo al editar el tour.`}
              </p>
            )}
          </div>
        ))}
    </section>
  );
}
