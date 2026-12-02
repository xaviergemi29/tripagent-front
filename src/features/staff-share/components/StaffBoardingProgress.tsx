import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { BOARDING_REFETCH_MS } from "@/features/boarding/utils/boarding.util";

interface StaffBoardingProgressProps {
  boarded: number;
  total: number;
}

/** Texto del faltante con concordancia: "Falta 1 pasajero…" / "Faltan N pasajeros…". */
export const describeMissingPassengers = (missing: number): string =>
  missing === 0
    ? "¡Todos los pasajeros abordaron!"
    : missing === 1
      ? "Falta 1 pasajero por abordar"
      : `Faltan ${missing} pasajeros por abordar`;

/** Progreso de abordaje siempre visible (Pase de lista y Croquis del vehículo). */
export function StaffBoardingProgress({ boarded, total }: StaffBoardingProgressProps) {
  const percent = total > 0 ? Math.round((boarded / total) * 100) : 0;
  const missing = Math.max(0, total - boarded);

  return (
    <section
      aria-label="Progreso de abordaje"
      className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-base font-bold text-slate-900" aria-live="polite">
          Abordados: {boarded} de {total}
        </p>
        <span className="text-xs font-semibold text-slate-500">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Pasajeros abordados"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={cn("h-full rounded-full bg-emerald-600 transition-all")}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p
        className={cn(
          "text-sm",
          missing === 0 ? "font-semibold text-emerald-700" : "text-slate-600",
        )}
      >
        {total === 0 ? "Aún no hay pasajeros registrados" : describeMissingPassengers(missing)}
      </p>
      <p className="flex items-center gap-1 text-[11px] text-slate-400">
        <RefreshCw className="h-3 w-3" aria-hidden />
        Actualización automática cada {BOARDING_REFETCH_MS / 1000} s
      </p>
    </section>
  );
}
