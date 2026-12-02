"use client";

import { useMemo } from "react";
import {
  Users,
  AlertCircle,
  Bus,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  UserPlus,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TourMetrics } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import type { Currency } from "@/shared/constants/domain.constants";
import { TourDateRange } from "./TourDateRange";
import { TourActionsMenu } from "./TourActionsMenu";
import { formatCurrency } from "@/shared/utils/currency.util";
import { GuidedTourButton } from "@/features/onboarding/components/GuidedTourButton";
import { TOUR_TARGET } from "@/features/onboarding/constants/guided-tours";

interface TourDashboardHeaderProps {
  title: string;
  departureDateTime: string;
  /** Regreso del tour (`YYYY-MM-DD`); `null` en tours anteriores sin fecha de regreso. */
  returnDate?: string | null;
  currency: Currency;
  metrics: TourMetrics;
  logistics: { assigned: number; total: number; unassigned: number };
  /** Abre «Inscribir viajero» (inscripción directa); sin acción no se ofrece. */
  onEnrollTraveler?: () => void;
  /** No quedan lugares: el botón se deshabilita. */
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
  logistics,
  onEnrollTraveler,
  isEnrollmentFull = false,
  onCancelTour,
  onShareWithStaff,
  hasActiveStaffShare = false,
  onStartGuide,
}: TourDashboardHeaderProps) {
  const occupancyStats = useMemo(() => {
    const maxCapacity = metrics.occupancy.max;
    const currentOccupancy = metrics.occupancy.current;
    const availableSeats = Math.max(0, maxCapacity - currentOccupancy);
    const occupancyPercentage =
      maxCapacity > 0 ? Math.round((currentOccupancy / maxCapacity) * 100) : 0;

    return { maxCapacity, currentOccupancy, availableSeats, occupancyPercentage };
  }, [metrics.occupancy]);

  const financeStats = useMemo(() => {
    // Confiamos ciegamente en el BE. Adiós a iterar .reduce() en el FE.
    const totalCollected = metrics.revenue.collected;
    const totalProjected = metrics.revenue.projected;
    const balanceDue = Math.max(0, totalProjected - totalCollected);

    return { totalCollected, totalProjected, balanceDue };
  }, [metrics.revenue]);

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
          <div className="flex shrink-0 items-center gap-2">
            {onShareWithStaff && (
              <Button
                size="lg"
                variant="outline"
                onClick={onShareWithStaff}
                data-tour={TOUR_TARGET.DASHBOARD_STAFF_SHARE}
                className="relative h-11 border-indigo-200 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100"
              >
                <ClipboardCheck className="mr-2 h-5 w-5" /> Compartir lista de abordaje
                {hasActiveStaffShare && (
                  <span
                    role="img"
                    aria-label="Enlace vigente"
                    className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
                  />
                )}
              </Button>
            )}
            {onEnrollTraveler && (
              <Button
                size="lg"
                onClick={onEnrollTraveler}
                disabled={isEnrollmentFull}
                title={isEnrollmentFull ? "El tour no tiene lugares disponibles" : undefined}
                data-tour={TOUR_TARGET.DASHBOARD_ENROLL_TRAVELER}
                className="h-11 bg-indigo-600 text-white shadow-md hover:bg-indigo-700"
              >
                <UserPlus className="mr-2 h-5 w-5" /> Inscribir viajero
              </Button>
            )}
            <TourActionsMenu onCancelTour={onCancelTour} className="h-10 w-10 shrink-0 p-0" />
          </div>
        )}
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-tour={TOUR_TARGET.DASHBOARD_KPIS}>
        {/* KPI 1: OCCUPANCY */}
        <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Ocupación & Cupos
              </span>
              <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                <Users className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900">
                {occupancyStats.currentOccupancy}
              </span>
              <span className="text-lg font-semibold text-slate-400">
                / {occupancyStats.maxCapacity}
              </span>
              <Badge
                variant="secondary"
                className={`ml-auto border font-bold ${
                  occupancyStats.occupancyPercentage >= 100
                    ? "border-red-200 bg-red-50 text-red-700"
                    : occupancyStats.occupancyPercentage > 70
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-indigo-200 bg-indigo-50 text-indigo-700"
                }`}
              >
                {occupancyStats.occupancyPercentage}%
              </Badge>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  occupancyStats.occupancyPercentage >= 100
                    ? "bg-red-500"
                    : occupancyStats.occupancyPercentage > 70
                      ? "bg-emerald-500"
                      : "bg-indigo-600"
                }`}
                style={{ width: `${Math.min(100, occupancyStats.occupancyPercentage)}%` }}
              />
            </div>
          </div>

          <p className="mt-3 text-xs font-medium text-slate-500">
            {occupancyStats.maxCapacity === 0
              ? "⚠️ Asigna un vehículo para fijar cupo"
              : occupancyStats.availableSeats > 0
                ? `${occupancyStats.availableSeats} lugares libres para vender`
                : "Cupo completo (100% vendido)"}
          </p>
        </Card>

        {/* KPI 2: FINANCES */}
        <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Finanzas & Cobranza
              </span>
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                <Banknote className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-3xl font-black tracking-tight text-slate-900">
                {formatCurrency(financeStats.totalCollected, { currency })}
              </span>
            </div>

            <p className="mt-1 text-xs font-medium text-slate-500">
              Proyectado total:{" "}
              <span className="font-semibold text-slate-700">
                {formatCurrency(financeStats.totalProjected, { currency })}
              </span>
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
            <span className="font-medium text-slate-500">Por recaudar:</span>
            <span className="font-bold text-rose-600">
              {formatCurrency(financeStats.balanceDue, { currency })}
            </span>
          </div>
        </Card>

        {/* KPI 3: PENDING VALIDATIONS */}
        <Card className="flex flex-col justify-between border border-slate-200/80 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Asignación Pendiente
              </span>
              <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                <Bus className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-black tracking-tight text-slate-900">
                {logistics.unassigned}
              </span>
              <span className="text-sm font-semibold text-slate-500">Sin Asiento</span>
            </div>

            <div className="mt-1 flex items-center gap-1 text-xs font-semibold">
              {logistics.unassigned === 0 ? (
                <span className="flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" /> 100% asignados
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-600">
                  <AlertCircle className="h-3.5 w-3.5" /> Faltan {logistics.unassigned} por asignar
                </span>
              )}
            </div>
          </div>

          <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs font-medium text-slate-500">
            Asignados: <strong className="text-slate-800">{logistics.assigned}</strong> de{" "}
            <strong className="text-slate-800">{logistics.total}</strong> pasajeros
          </p>
        </Card>
      </div>
    </div>
  );
}
