import { ClipboardCheck, Info, UserPlus } from "lucide-react";
import { TourDateRange } from "../header/TourDateRange";
import { TourActionsMenu } from "../header/TourActionsMenu";
import { GuidedTourButton } from "@/features/onboarding/components/GuidedTourButton";
import { ACTIVE_STAFF_SHARE_LABEL } from "../header/TourDashboardHeader";
import { TOUR_TARGET } from "@/features/onboarding/constants/guided-tours";

interface MobileHeaderProps {
  tourTitle: string;
  departureDateTime: string;
  /** Regreso del tour (`YYYY-MM-DD`); `null` en tours anteriores sin fecha de regreso. */
  returnDate?: string | null;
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

export function MobileHeader({
  tourTitle,
  departureDateTime,
  returnDate,
  onEnrollTraveler,
  isEnrollmentFull = false,
  onCancelTour,
  onShareWithStaff,
  hasActiveStaffShare = false,
  onStartGuide,
}: MobileHeaderProps) {
  const hasActions = onEnrollTraveler || onShareWithStaff || onCancelTour;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-black text-slate-900">{tourTitle}</h1>
          <TourDateRange departureDateTime={departureDateTime} returnDate={returnDate} />
        </div>
        {onStartGuide && (
          <GuidedTourButton
            variant="icon"
            label="Ver guía de este panel"
            onClick={onStartGuide}
            className="-mt-1 -mr-2"
          />
        )}
      </div>

      {hasActions && (
        <div className="flex flex-wrap items-center gap-2">
          {onEnrollTraveler && (
            <button
              onClick={onEnrollTraveler}
              disabled={isEnrollmentFull}
              aria-describedby={isEnrollmentFull ? "mobile-enrollment-full-hint" : undefined}
              data-tour={TOUR_TARGET.DASHBOARD_ENROLL_TRAVELER}
              className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 font-semibold whitespace-nowrap text-white shadow-sm shadow-indigo-200 transition-all hover:bg-indigo-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Inscribir viajero
            </button>
          )}
          {onShareWithStaff && (
            <button
              onClick={onShareWithStaff}
              data-tour={TOUR_TARGET.DASHBOARD_STAFF_SHARE}
              className="relative flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 font-semibold text-indigo-700 transition-all hover:bg-indigo-100 active:scale-95"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              Lista abordaje
              {hasActiveStaffShare && (
                <span
                  role="img"
                  aria-label={ACTIVE_STAFF_SHARE_LABEL}
                  className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
                />
              )}
            </button>
          )}
          <TourActionsMenu
            onCancelTour={onCancelTour}
            className="h-11 w-11 shrink-0 rounded-xl p-0"
          />
        </div>
      )}
      {/* En celular no hay tooltip: el motivo del botón deshabilitado queda a la vista. */}
      {onEnrollTraveler && isEnrollmentFull && (
        <p
          id="mobile-enrollment-full-hint"
          className="flex items-center gap-1.5 text-xs font-medium text-slate-500"
        >
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Sin lugares disponibles
        </p>
      )}
    </div>
  );
}
