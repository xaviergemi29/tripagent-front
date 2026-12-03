"use client";

import { Users, Armchair, Banknote, ClipboardCheck, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { TourMetrics } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import type { Currency } from "@/shared/constants/domain.constants";
import { TourDateRange } from "./TourDateRange";
import { TourActionsMenu } from "./TourActionsMenu";
import { formatCurrency } from "@/shared/utils/currency.util";
import { FinanceKpiLines } from "../finance/FinanceKpiLines";
import type { FinanceKpis } from "../../utils/finance-kpis.util";
import { getOccupancyKpi, getSeatAssignmentKpi } from "../../utils/dashboard-kpis.util";
import {
  OccupancyBadge,
  OccupancyBar,
  OccupancyStatusLine,
  SeatAssignmentStatus,
  SeatAssignmentTotals,
} from "./DashboardKpiStatus";
import { GuidedTourButton } from "@/features/onboarding/components/GuidedTourButton";
import { TOUR_TARGET } from "@/features/onboarding/constants/guided-tours";

/** Textos de ayuda del encabezado (también los usa el celular). */
export const ENROLLMENT_FULL_MESSAGE = "El tour no tiene lugares disponibles";
export const ACTIVE_STAFF_SHARE_LABEL = "Enlace de lista de abordaje vigente";

const TOOLTIP_CLASS = "bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white";

interface TourDashboardHeaderProps {
  title: string;
  departureDateTime: string;
  /** Regreso del tour (`YYYY-MM-DD`); `null` en tours anteriores sin fecha de regreso. */
  returnDate?: string | null;
  currency: Currency;
  metrics: TourMetrics;
  /** KPI de cobranza ya calculado (`getFinanceKpis`). */
  finance: FinanceKpis;
  logistics: { assigned: number; total: number; unassigned: number };
  /** El tour usa asientos: sin transporte no se muestra el KPI de asignación de asientos. */
  requiresSeats?: boolean;
  /** Abre «Inscribir viajero» (inscripción directa); sin acción no se ofrece. */
  onEnrollTraveler?: () => void;
  /** No quedan lugares: el botón se deshabilita y un tooltip explica por qué. */
  isEnrollmentFull?: boolean;
  /** Sin acción (tour finalizado o cancelado) no se ofrece cancelar el tour. */
  onCancelTour?: () => void;
  /** Abre "Compartir con staff"; sin acción (tour cerrado o sin permiso) no se ofrece. */
  onShareWithStaff?: () => void;
  /** Hay un enlace de lista de abordaje vigente: el botón lo indica con un punto verde. */
  hasActiveStaffShare?: boolean;
  /** Repite la guía interactiva del Centro de Control («Ver guía»). */
  onStartGuide?: () => void;
}

export function TourDashboardHeader({
  title,
  departureDateTime,
  returnDate,
  currency,
  metrics,
  finance,
  logistics,
  requiresSeats = true,
  onEnrollTraveler,
  isEnrollmentFull = false,
  onCancelTour,
  onShareWithStaff,
  hasActiveStaffShare = false,
  onStartGuide,
}: TourDashboardHeaderProps) {
  const occupancy = getOccupancyKpi(metrics.occupancy);
  const seats = getSeatAssignmentKpi(logistics);

  const staffShareButton = onShareWithStaff && (
    <Button
      size="lg"
      variant="outline"
      onClick={onShareWithStaff}
      data-tour={TOUR_TARGET.DASHBOARD_STAFF_SHARE}
      aria-describedby={hasActiveStaffShare ? "staff-share-active-indicator" : undefined}
      className="relative h-11 border-indigo-200 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100"
    >
      <ClipboardCheck className="mr-2 h-5 w-5" aria-hidden="true" /> Compartir lista de abordaje
      {hasActiveStaffShare && (
        <span
          id="staff-share-active-indicator"
          role="img"
          aria-label={ACTIVE_STAFF_SHARE_LABEL}
          className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
        />
      )}
    </Button>
  );

  const enrollButton = onEnrollTraveler && (
    <Button
      size="lg"
      onClick={onEnrollTraveler}
      disabled={isEnrollmentFull}
      data-tour={TOUR_TARGET.DASHBOARD_ENROLL_TRAVELER}
      className="h-11 bg-indigo-600 text-white shadow-md hover:bg-indigo-700"
    >
      <UserPlus className="mr-2 h-5 w-5" aria-hidden="true" /> Inscribir viajero
    </Button>
  );

  return (
    <div className="space-y-6 border-b bg-white px-6 py-8">
      {/* HEADER SECTION */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            {onStartGuide && (
              <GuidedTourButton
                variant="icon"
                label="Ver guía de este panel"
                onClick={onStartGuide}
              />
            )}
          </div>
          <TourDateRange departureDateTime={departureDateTime} returnDate={returnDate} />
        </div>
        {(onEnrollTraveler || onCancelTour || onShareWithStaff) && (
          <TooltipProvider delayDuration={150}>
            <div className="flex shrink-0 items-center gap-2">
              {staffShareButton &&
                (hasActiveStaffShare ? (
                  <Tooltip>
                    <TooltipTrigger asChild>{staffShareButton}</TooltipTrigger>
                    <TooltipContent side="bottom" className={TOOLTIP_CLASS}>
                      {ACTIVE_STAFF_SHARE_LABEL}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  staffShareButton
                ))}
              {enrollButton &&
                (isEnrollmentFull ? (
                  // Un botón deshabilitado no recibe el cursor: el tooltip va en un contenedor enfocable.
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        aria-label={`Inscribir viajero: ${ENROLLMENT_FULL_MESSAGE}`}
                        className="inline-flex cursor-not-allowed rounded-md focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
                      >
                        {enrollButton}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className={TOOLTIP_CLASS}>
                      {ENROLLMENT_FULL_MESSAGE}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  enrollButton
                ))}
              <TourActionsMenu onCancelTour={onCancelTour} className="h-10 w-10 shrink-0 p-0" />
            </div>
          </TooltipProvider>
        )}
      </div>

      {/* KPI GRID: sin transporte no hay KPI de asientos (misma regla que la pestaña Asientos). */}
      <div
        className={cn(
          "grid grid-cols-1 gap-4",
          requiresSeats ? "md:grid-cols-3" : "md:grid-cols-2",
        )}
        data-tour={TOUR_TARGET.DASHBOARD_KPIS}
      >
        {/* KPI 1: OCCUPANCY */}
        <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Ocupación & cupos
              </span>
              <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900">{occupancy.occupiedSeats}</span>
              <span className="text-lg font-semibold text-slate-400">
                / {occupancy.sellableCapacity}
              </span>
              <OccupancyBadge kpi={occupancy} className="ml-auto" />
            </div>

            <OccupancyBar kpi={occupancy} className="mt-3" />
          </div>

          <OccupancyStatusLine kpi={occupancy} className="mt-3" />
        </Card>

        {/* KPI 2: FINANCES */}
        <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Finanzas & cobranza
              </span>
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                <Banknote className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-3xl font-black tracking-tight text-slate-900">
                {formatCurrency(finance.collected, { currency })}
              </span>
            </div>

            <p className="mt-1 text-xs font-medium text-slate-500">Cobrado hasta hoy</p>
          </div>

          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <FinanceKpiLines finance={finance} currency={currency} showHelp />
          </div>
        </Card>

        {/* KPI 3: SEATS (solo tours con transporte) */}
        {requiresSeats && (
          <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Asignación de asientos
                </span>
                <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                  <Armchair className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-black tracking-tight text-slate-900">
                  {seats.pending}
                </span>
                <span className="text-sm font-semibold text-slate-500">Sin asiento</span>
              </div>

              <div className="mt-1">
                <SeatAssignmentStatus kpi={seats} />
              </div>
            </div>

            <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs font-medium text-slate-500">
              <SeatAssignmentTotals kpi={seats} />
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
