import { CalendarCheck, CalendarRange } from "lucide-react";
import { formatForDateInput, formatLocalDate } from "@/shared/utils/tour-date.util";
import { formatTourDurationBadge, getTourDuration } from "@/features/tours/utils/tour-summary.util";

interface TourDateRangeProps {
  departureDateTime: string;
  returnDate?: string | null;
}

/**
 * Fechas del tour en el encabezado del Centro de Control:
 * - escritorio (`md+`): una línea "Salida: … → Regreso: …" + píldora de duración;
 * - celular: Salida y Regreso en dos líneas alineadas (sin flecha) y la píldora debajo;
 * - mismo día: "Salida: …" + "Ida y vuelta el mismo día"; sin regreso (tours anteriores): solo la salida.
 * La salida es solo fecha (el tour no guarda hora de salida; las horas son por punto de abordaje).
 */
export function TourDateRange({ departureDateTime, returnDate }: TourDateRangeProps) {
  const departure = formatForDateInput(departureDateTime);
  const returnDay = returnDate ? formatForDateInput(returnDate) : "";
  const duration = returnDay ? getTourDuration(departure, returnDay) : null;
  const isMultiDay = duration !== null && duration.nights > 0;

  return (
    <div className="mt-1.5 flex flex-col gap-1.5 text-sm font-medium text-slate-600 md:flex-row md:flex-wrap md:items-center md:gap-x-3">
      <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-x-2">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <CalendarRange
            className="h-[15px] w-[15px] shrink-0 text-indigo-600"
            aria-hidden="true"
          />
          <span className="min-w-16 font-semibold text-slate-800 md:min-w-0">Salida:</span>
          {departure ? formatLocalDate(departure, { withYear: true }) : "Fecha por definir"}
        </span>
        {isMultiDay && (
          <>
            <span aria-hidden="true" className="hidden text-slate-400 md:inline">
              →
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CalendarCheck
                className="h-[15px] w-[15px] shrink-0 text-indigo-600 md:hidden"
                aria-hidden="true"
              />
              <span className="min-w-16 font-semibold text-slate-800 md:min-w-0">Regreso:</span>
              {formatLocalDate(returnDay, { withYear: true })}
            </span>
          </>
        )}
      </div>
      {duration && (
        <span className="w-fit rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-slate-700">
          {formatTourDurationBadge(duration)}
        </span>
      )}
    </div>
  );
}
