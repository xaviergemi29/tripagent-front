import { Users, Banknote, Armchair } from "lucide-react";
import { formatCurrency } from "@/shared/utils/currency.util";
import { type Currency, DEFAULT_CURRENCY } from "@/shared/constants/domain.constants";
import type { FinanceKpis } from "../../utils/finance-kpis.util";
import { getOccupancyKpi, getSeatAssignmentKpi } from "../../utils/dashboard-kpis.util";
import { FinanceKpiLines } from "../finance/FinanceKpiLines";
import {
  OccupancyBadge,
  OccupancyBar,
  OccupancyStatusLine,
  SeatAssignmentStatus,
  SeatAssignmentTotals,
} from "../header/DashboardKpiStatus";

interface MobileKpiCardsProps {
  metrics: {
    occupancy: { max: number; current: number };
    logistics: { total: number; assigned: number; unassigned: number };
  };
  /** KPI de cobranza ya calculado (`getFinanceKpis`). */
  finance: FinanceKpis;
  /** Moneda del tour: los importes se muestran en su divisa original. */
  currency?: Currency;
  /** El tour usa asientos: sin transporte no se muestra el KPI de asignación de asientos. */
  requiresSeats?: boolean;
}

/**
 * KPI del Centro de Control en celular. Mismas reglas y textos que el escritorio
 * (`TourDashboardHeader`): `getOccupancyKpi` y `getSeatAssignmentKpi`.
 */
export function MobileKpiCards({
  metrics,
  finance,
  currency = DEFAULT_CURRENCY,
  requiresSeats = true,
}: MobileKpiCardsProps) {
  const occupancy = getOccupancyKpi(metrics.occupancy);
  const seats = getSeatAssignmentKpi(metrics.logistics);

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Ocupación & cupos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <div className="rounded-full bg-slate-100 p-1.5 text-slate-600">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Ocupación & cupos
          </span>
        </div>
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-2xl font-black text-slate-900">
            {occupancy.occupiedSeats} / {occupancy.sellableCapacity}
          </span>
          <OccupancyBadge kpi={occupancy} />
        </div>
        <OccupancyBar kpi={occupancy} className="mb-1.5" />
        <OccupancyStatusLine kpi={occupancy} />
      </div>

      {/* 2. Finanzas & cobranza */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <div className="rounded-full bg-slate-100 p-1.5 text-slate-600">
            <Banknote className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Finanzas & cobranza
          </span>
        </div>
        <div className="mb-2">
          <span className="text-2xl font-black text-slate-900">
            {formatCurrency(finance.collected, { currency })}
          </span>
          <p className="text-xs font-medium text-slate-500">Cobrado hasta hoy</p>
        </div>
        <FinanceKpiLines finance={finance} currency={currency} />
      </div>

      {/* 3. Asignación de asientos (solo tours con transporte) */}
      {requiresSeats && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-full bg-slate-100 p-1.5 text-slate-600">
              <Armchair className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
              Asignación de asientos
            </span>
          </div>
          <div className="mb-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">{seats.pending}</span>
            <span className="text-sm font-semibold text-slate-500">Sin asiento</span>
          </div>
          <div className="mb-2">
            <SeatAssignmentStatus kpi={seats} />
          </div>
          <p className="text-xs font-medium text-slate-500">
            <SeatAssignmentTotals kpi={seats} />
          </p>
        </div>
      )}
    </div>
  );
}
