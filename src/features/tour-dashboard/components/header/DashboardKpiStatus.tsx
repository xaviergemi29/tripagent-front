import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  OccupancyKpi,
  OccupancyTone,
  SeatAssignmentKpi,
} from "../../utils/dashboard-kpis.util";

/**
 * Piezas visuales de los KPI "Ocupación & cupos" y "Asignación de asientos", iguales en escritorio
 * (`TourDashboardHeader`) y celular (`MobileKpiCards`). Las reglas viven en `dashboard-kpis.util`.
 */

const BADGE_TONE: Record<OccupancyTone, string> = {
  indigo: "border-indigo-200 bg-indigo-50 text-indigo-700",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  red: "border-red-200 bg-red-50 text-red-700",
};

const BAR_TONE: Record<OccupancyTone, string> = {
  indigo: "bg-indigo-600",
  emerald: "bg-emerald-600",
  red: "bg-red-600",
};

/** Porcentaje de ocupación con el color del semáforo. */
export function OccupancyBadge({ kpi, className }: { kpi: OccupancyKpi; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold",
        BADGE_TONE[kpi.tone],
        className,
      )}
    >
      {kpi.percentage} %
    </span>
  );
}

/** Barra de ocupación (tope visual en 100 %). */
export function OccupancyBar({ kpi, className }: { kpi: OccupancyKpi; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label="Ocupación del tour"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={kpi.barPercentage}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-slate-100", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-500", BAR_TONE[kpi.tone])}
        style={{ width: `${kpi.barPercentage}%` }}
      />
    </div>
  );
}

/** Texto inferior del KPI de ocupación: sin vehículo, sobreventa, lleno o lugares libres. */
export function OccupancyStatusLine({ kpi, className }: { kpi: OccupancyKpi; className?: string }) {
  const hasAlert = kpi.status === "NO_CAPACITY" || kpi.status === "OVERBOOKED";
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-xs font-medium",
        kpi.status === "OVERBOOKED"
          ? "text-red-700"
          : kpi.status === "NO_CAPACITY"
            ? "text-amber-700"
            : "text-slate-500",
        className,
      )}
    >
      {hasAlert && (
        <AlertCircle
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            kpi.status === "OVERBOOKED" ? "text-red-600" : "text-amber-600",
          )}
          aria-hidden="true"
        />
      )}
      {kpi.message}
    </p>
  );
}

/** Subestado del KPI de asientos: "100 % asignados" o "Falta(n) N por asignar". */
export function SeatAssignmentStatus({ kpi }: { kpi: SeatAssignmentKpi }) {
  return (
    <span
      className={cn(
        "flex items-center gap-1 text-xs font-semibold",
        kpi.isComplete ? "text-emerald-600" : "text-amber-700",
      )}
    >
      {kpi.isComplete ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
      )}
      {kpi.statusMessage}
    </span>
  );
}

/** Pie del KPI de asientos: "Asignados: X de N pasajeros". */
export function SeatAssignmentTotals({ kpi }: { kpi: SeatAssignmentKpi }) {
  return (
    <>
      Asignados: <strong className="text-slate-800">{kpi.assigned}</strong> de{" "}
      <strong className="text-slate-800">{kpi.total}</strong> {kpi.totalLabel}
    </>
  );
}
