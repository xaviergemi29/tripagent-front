import { Armchair, CheckCircle2, MousePointerClick } from "lucide-react";
import { cn } from "@/lib/utils";
import { PASSENGER_ROLE_DICT } from "@/shared/utils/config/status-dictionaries.config";
import type { SeatPassengerGroup } from "../../utils/booking-group.util";
import { getBookingGroupTone } from "../../utils/booking-group.util";
import { BookingGroupMarker } from "../booking-group/BookingGroupMarker";

interface SeatGroupCardProps {
  group: SeatPassengerGroup;
  selectedPassengerId: string | null;
  /** Sin callback (Modo Auditoría) solo se consulta. Volver a tocar al elegido lo suelta (`null`). */
  onSelectPassenger?: (passengerId: string | null) => void;
  /** "compact": panel lateral de escritorio; "touch": hoja inferior del celular (filas de 48 px). */
  density?: "compact" | "touch";
}

/** Bloque de una reserva en Asientos: titular y acompañantes, progreso y estado de cada uno. */
export function SeatGroupCard({
  group,
  selectedPassengerId,
  onSelectPassenger,
  density = "compact",
}: SeatGroupCardProps) {
  const total = group.passengers.length;
  const isComplete = group.seatedCount === total;
  const isTouch = density === "touch";
  const tone = getBookingGroupTone(group.bookingId);

  return (
    <section
      aria-label={`Reserva de ${group.holderName}`}
      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <header className={cn("flex items-center gap-2.5 bg-slate-50/70", isTouch ? "p-3" : "p-2.5")}>
        <BookingGroupMarker bookingId={group.bookingId} holderName={group.holderName} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{group.holderName}</p>
          <p className="text-xs text-slate-500">
            {total} {total === 1 ? "viajero" : "viajeros"} ·{" "}
            <span className={isComplete ? "font-medium text-emerald-700" : "text-slate-600"}>
              {group.seatedCount} de {total} con asiento
            </span>
          </p>
        </div>
        {isComplete && (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Grupo completo" />
        )}
      </header>
      <div
        className="h-1 w-full bg-slate-100"
        role="progressbar"
        aria-label={`${group.seatedCount} de ${total} con asiento`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={group.seatedCount}
      >
        <div
          className={cn("h-full transition-all", isComplete ? "bg-emerald-500" : tone.accent)}
          style={{ width: `${(group.seatedCount / total) * 100}%` }}
        />
      </div>

      <ul className="divide-y divide-slate-100">
        {group.passengers.map((passenger) => {
          const isSelected = selectedPassengerId === passenger.id;
          const seat = passenger.seatNumber;
          return (
            <li
              key={passenger.id}
              className={cn(
                "flex items-center gap-2.5",
                isTouch ? "min-h-14 px-3 py-2" : "px-2.5 py-2",
                isSelected && "bg-indigo-50/70",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{passenger.fullName}</p>
                <p className="text-[11px] text-slate-500">
                  {PASSENGER_ROLE_DICT[passenger.role]}
                  {isSelected && (
                    <span className="ml-1 font-semibold text-indigo-700">
                      · Toca un asiento libre
                    </span>
                  )}
                </p>
              </div>
              {seat ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <Armchair className="h-3 w-3" aria-hidden="true" />
                  Asiento {seat}
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                  Sin asiento
                </span>
              )}
              {onSelectPassenger && (
                <button
                  type="button"
                  onClick={() => onSelectPassenger(isSelected ? null : passenger.id)}
                  aria-pressed={isSelected}
                  aria-label={
                    seat
                      ? `Mover a ${passenger.fullName} de asiento`
                      : `Asignar asiento a ${passenger.fullName}`
                  }
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors active:scale-95",
                    isTouch ? "h-10 min-w-20 px-3" : "h-8 px-2.5",
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : seat
                        ? "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
                  )}
                >
                  {isSelected ? (
                    <>
                      <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
                      Elegido
                    </>
                  ) : seat ? (
                    "Mover"
                  ) : (
                    "Asignar"
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
