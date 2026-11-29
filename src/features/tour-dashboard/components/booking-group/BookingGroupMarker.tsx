import { cn } from "@/lib/utils";
import { getBookingGroupTone, getHolderInitial } from "../../utils/booking-group.util";

interface BookingGroupMarkerProps {
  bookingId: string;
  /** Titular de la reserva: da la inicial y el texto accesible. */
  holderName: string;
  size?: "sm" | "md";
  /** Muestra "Grupo de {titular}" junto al círculo. */
  showLabel?: boolean;
  className?: string;
}

/**
 * Indicador de reserva (un solo diseño en Asientos, Staff y Hospedaje): círculo con la inicial del
 * titular y un color estable por `bookingId`. El color nunca es la única pista: el nombre del titular
 * acompaña siempre (visible o como texto accesible).
 */
export function BookingGroupMarker({
  bookingId,
  holderName,
  size = "sm",
  showLabel = false,
  className,
}: BookingGroupMarkerProps) {
  const tone = getBookingGroupTone(bookingId);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-1",
          tone.marker,
          size === "sm" ? "h-5 w-5 text-[10px]" : "h-8 w-8 text-xs",
        )}
      >
        {getHolderInitial(holderName)}
      </span>
      {showLabel ? (
        <span className="truncate text-xs text-slate-500">Grupo de {holderName}</span>
      ) : (
        <span className="sr-only">Grupo de {holderName}</span>
      )}
    </span>
  );
}
