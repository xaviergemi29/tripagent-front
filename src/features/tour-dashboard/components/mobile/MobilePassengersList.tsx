"use client";

import type { TitularRowOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import type { Currency } from "@/shared/constants/domain.constants";
import { useTravelerGroupActions } from "@/features/tour-dashboard/hooks/useTravelerGroupActions";
import { TravelerGroupDialogs } from "@/features/tour-dashboard/components/passengers/TravelerGroupDialogs";
import {
  downloadOperatorStatement,
  type OperatorStatementDownloadContext,
} from "@/features/tour-dashboard/utils/statement-agency.util";
import type { BookingWhatsAppBankAccounts } from "@/shared/utils/booking-whatsapp.util";
import { SyncingBookingCard } from "@/features/tour-dashboard/components/passengers/PassengersSkeleton";
import { getTravelerListEmptyState } from "@/features/tour-dashboard/utils/dashboard-travelers.util";
import { Button } from "@/components/ui/button";
import { BookingCard } from "./BookingCard";

interface MobilePassengersListProps {
  tourId: string;
  /** Grupos ya filtrados (`filterDashboardTravelers`). */
  travelers: TitularRowOutput[];
  tourCurrency: Currency;
  isAuditMode: boolean;
  requiresSeats?: boolean;
  /** Lugares libres del tour (para "Agregar lugar al grupo"). */
  freeSeatsCount?: number;
  /** Datos del tour y la agencia para el estado de cuenta PDF (los mismos que en escritorio). */
  statementContext: OperatorStatementDownloadContext;
  /** Datos de transferencia de la agencia para "Enviar por WhatsApp" (con la tarjeta si existe). */
  bankAccounts?: BookingWhatsAppBankAccounts;
  onAssignSeatClick: (passengerId: string) => void;
  onRowClick: (id: string) => void;
  /** Reserva a la que llevó una notificación (`?bookingId=`): su tarjeta se resalta. */
  highlightedBookingId?: string | null;
  /** Reservas que se están actualizando (baja o cancelación): se dibujan como skeleton. */
  syncingBookingIds?: ReadonlySet<string>;
  /** Filtro "Canceladas" activo (lista de reservas canceladas por el cliente). */
  isCancelledView?: boolean;
  /** Reservas activas y canceladas del tour, sin filtrar (para el estado vacío). */
  activeCount?: number;
  cancelledCount?: number;
  /** "Limpiar filtros" del estado vacío (mismo comportamiento que en escritorio). */
  onClearFilters?: () => void;
  /** Tour CANCELADO por la agencia (estado vacío que remite a «Reembolsos»). */
  isTourCancelled?: boolean;
}

/**
 * Tarjetas de reservas del Centro de Control en celular, con estado vacío y contador. Las acciones
 * del grupo (agregar lugar, dar de baja, liberar, transferir) son las de escritorio
 * (`useTravelerGroupActions` + `TravelerGroupDialogs`); en Modo Auditoría no se ofrecen.
 */
export function MobilePassengersList({
  tourId,
  travelers,
  tourCurrency,
  isAuditMode,
  requiresSeats,
  freeSeatsCount,
  statementContext,
  bankAccounts,
  onAssignSeatClick,
  onRowClick,
  highlightedBookingId = null,
  syncingBookingIds,
  isCancelledView = false,
  activeCount = travelers.length,
  cancelledCount = 0,
  onClearFilters,
  isTourCancelled = false,
}: MobilePassengersListProps) {
  const groupActions = useTravelerGroupActions(tourId);
  const emptyState = getTravelerListEmptyState({
    isCancelledView,
    activeCount,
    cancelledCount,
    visibleCount: travelers.length,
    isTourCancelled,
  });

  return (
    <>
      <div className="space-y-3">
        {travelers.map((titular) =>
          syncingBookingIds?.has(titular.bookingId) ? (
            <SyncingBookingCard key={titular.id} bookingId={titular.bookingId} />
          ) : (
            <BookingCard
              key={titular.id}
              titular={titular}
              tourCurrency={tourCurrency}
              tourTitle={statementContext.tourTitle}
              bankAccounts={bankAccounts}
              requiresSeats={requiresSeats}
              onAssignSeatClick={onAssignSeatClick}
              onRowClick={onRowClick}
              isAuditMode={isAuditMode}
              onDownloadReceiptClick={(t) => void downloadOperatorStatement(t, statementContext)}
              onTransferPassengerClick={groupActions.openTransfer}
              onRemovePassengerClick={groupActions.openRemovePassenger}
              onRemoveTitularClick={groupActions.openRemoveTitular}
              isHighlighted={titular.bookingId === highlightedBookingId}
              onRemoveGhostSlotClick={(bookingId) =>
                groupActions.openReleaseSlot(bookingId, titular.fullName)
              }
              onAddPassengerClick={groupActions.openAddPassenger}
              isAdding={groupActions.isAdding}
              isRemovingGhost={groupActions.isRemovingGhost}
              freeSeatsCount={freeSeatsCount}
            />
          ),
        )}

        {emptyState && (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-slate-500">
            <p className="text-sm font-medium">{emptyState.message}</p>
            {emptyState.canClearFilters && onClearFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={onClearFilters}
                className="h-11 px-5 text-base text-slate-700 sm:text-sm"
              >
                Limpiar filtros
              </Button>
            )}
          </div>
        )}
      </div>

      {travelers.length > 0 && (
        <p className="py-6 text-center text-xs font-medium text-slate-500">
          {travelers.length === 1
            ? "Mostrando 1 reserva"
            : `Mostrando ${travelers.length} reservas`}
        </p>
      )}

      <TravelerGroupDialogs
        actions={groupActions}
        tourCurrency={tourCurrency}
        freeSeatsCount={freeSeatsCount}
        travelers={travelers}
      />
    </>
  );
}
