import type { ReactNode } from "react";
import { CheckCircle2, Loader2, Users } from "lucide-react";
import type { FlattenedPassenger } from "../../schemas/tour-dashboard.schema";
import { groupSeatPassengers } from "../../utils/booking-group.util";
import { SeatGroupCard } from "./SeatGroupCard";

interface SeatPassengersPanelProps {
  /** Pasajeros con derecho a asiento (con su asiento en vivo, `applyLiveSeats`). */
  passengers: FlattenedPassenger[];
  selectedPassengerId: string | null;
  /** Sin callback (Modo Auditoría) la lista solo se consulta. */
  onSelectPassenger?: (passengerId: string | null) => void;
  /** Hay un asiento guardándose: la lista ya refleja el cambio, la API aún no lo confirma. */
  isSaving?: boolean;
  /** Sección de staff (va arriba de las reservas). */
  staffSection?: ReactNode;
}

/** Panel lateral de Asientos en escritorio: staff + reservas (titular y acompañantes). */
export function SeatPassengersPanel({
  passengers,
  selectedPassengerId,
  onSelectPassenger,
  isSaving = false,
  staffSection,
}: SeatPassengersPanelProps) {
  const groups = groupSeatPassengers(passengers);
  const pendingCount = passengers.filter((passenger) => !passenger.seatNumber).length;

  return (
    <div className="flex h-[600px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 p-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-800">Pasajeros por reserva</h3>
          {isSaving && (
            <span
              role="status"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600"
            >
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              Guardando…
            </span>
          )}
        </div>
        <span
          className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800"
          aria-label={`Faltan por acomodar: ${pendingCount}`}
        >
          Faltan {pendingCount}
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {staffSection}

        {groups.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-500">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h4 className="text-sm font-semibold text-slate-800">
              Aún no hay pasajeros por sentar
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Aparecen aquí cuando su reserva cubre el anticipo.
            </p>
          </div>
        ) : (
          <>
            {pendingCount === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ¡Todos tienen asiento asignado!
              </p>
            ) : (
              onSelectPassenger && (
                <p className="px-1 text-xs text-slate-500">
                  Elige a un pasajero y después toca un asiento libre en el croquis.
                </p>
              )
            )}
            {groups.map((group) => (
              <SeatGroupCard
                key={group.bookingId}
                group={group}
                selectedPassengerId={selectedPassengerId}
                onSelectPassenger={onSelectPassenger}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
