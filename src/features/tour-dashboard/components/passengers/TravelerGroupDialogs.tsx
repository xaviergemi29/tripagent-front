"use client";

import type { TravelerGroupActions } from "@/features/tour-dashboard/hooks/useTravelerGroupActions";
import type { TitularRowOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { RESOLUTION_MODE } from "@/features/tour-dashboard/utils/booking-resolution.util";
import type { Currency } from "@/shared/constants/domain.constants";
import { AddPassengerDialog } from "./AddPassengerDialog";
import { ReleaseSlotDialog } from "./ReleaseSlotDialog";
import { BookingResolutionDialog } from "./BookingResolutionDialog";
import { TransferPassengerModal } from "./TransferPassengerModal";
import { formatBoardingPointLabel } from "@/shared/utils/boarding-point.util";

/**
 * Diálogos de las acciones del grupo (`useTravelerGroupActions`): agregar lugar, dar de baja,
 * liberar lugar pendiente y transferir. Los usan la tabla de escritorio y las tarjetas del celular.
 */
export function TravelerGroupDialogs({
  actions,
  tourCurrency,
  freeSeatsCount,
  travelers = [],
}: {
  actions: TravelerGroupActions;
  tourCurrency?: Currency;
  freeSeatsCount?: number;
  /** Grupos de la lista: la baja muestra la vista previa con el libro contable del grupo. */
  travelers?: TitularRowOutput[];
}) {
  const { titularToGrow, passengerToRemove, bookingToCancel, slotToRelease, transferTarget } =
    actions;
  const groupOfRemoved = passengerToRemove
    ? travelers.find((titular) => titular.bookingId === passengerToRemove.bookingId)
    : undefined;
  // Punto de abordaje actual del lugar que se transfiere y el del titular de su reserva.
  const groupOfTransfer = transferTarget
    ? travelers.find((titular) => titular.bookingId === transferTarget.bookingId)
    : undefined;
  const transferredSlot =
    groupOfTransfer?.id === transferTarget?.passengerId
      ? groupOfTransfer
      : groupOfTransfer?.companions.find(
          (companion) => companion.id === transferTarget?.passengerId,
        );
  const removedSeatLabel =
    groupOfRemoved?.id === passengerToRemove?.passengerId
      ? groupOfRemoved?.seatLabel
      : groupOfRemoved?.companions.find(
          (companion) => companion.id === passengerToRemove?.passengerId,
        )?.seatLabel;

  return (
    <>
      <AddPassengerDialog
        isOpen={!!titularToGrow}
        onClose={actions.closeAddPassenger}
        onConfirm={actions.confirmAddPassenger}
        titular={titularToGrow ?? undefined}
        tourCurrency={tourCurrency}
        isSubmitting={actions.isAdding}
        freeSeatsCount={freeSeatsCount}
      />

      <ReleaseSlotDialog
        isOpen={!!slotToRelease}
        onClose={actions.closeReleaseSlot}
        titularName={slotToRelease?.titularName || ""}
        onConfirm={actions.confirmReleaseSlot}
      />

      <BookingResolutionDialog
        isOpen={!!passengerToRemove}
        mode={RESOLUTION_MODE.REMOVE_PASSENGER}
        titular={groupOfRemoved}
        passengerName={passengerToRemove?.name}
        seatLabel={removedSeatLabel ?? null}
        tourCurrency={tourCurrency}
        isSubmitting={actions.isRemoving}
        onConfirm={(resolution) => actions.confirmRemovePassenger(resolution, tourCurrency)}
        onClose={actions.closeRemovePassenger}
        promoteCandidates={passengerToRemove?.promoteCandidates}
        onPromote={actions.promoteToTitular}
        isPromoting={actions.isPromoting}
        onCancelBookingInstead={
          groupOfRemoved ? () => actions.cancelBookingInstead(groupOfRemoved) : undefined
        }
      />

      <BookingResolutionDialog
        isOpen={!!bookingToCancel}
        mode={RESOLUTION_MODE.CANCEL_BOOKING}
        titular={
          travelers.find((titular) => titular.bookingId === bookingToCancel?.bookingId) ??
          bookingToCancel ??
          undefined
        }
        passengerName={bookingToCancel?.fullName}
        tourCurrency={tourCurrency}
        isSubmitting={actions.isCancellingBooking}
        onConfirm={actions.confirmCancelBooking}
        onClose={actions.closeCancelBooking}
      />

      {transferTarget && (
        <TransferPassengerModal
          key={`${transferTarget.bookingId}-${transferTarget.passengerId}`}
          open
          onOpenChange={(open) => {
            if (!open) actions.closeTransfer();
          }}
          bookingId={transferTarget.bookingId}
          passengerId={transferTarget.passengerId}
          role={transferTarget.role}
          currentName={transferTarget.currentName}
          currentWhatsapp={transferTarget.currentWhatsapp}
          tourId={actions.tourId}
          currentBoardingPoint={transferredSlot?.boardingPoint ?? null}
          titularBoardingPoint={groupOfTransfer?.boardingPoint ?? null}
          titularBoardingPointLabel={
            groupOfTransfer ? formatBoardingPointLabel(groupOfTransfer) : null
          }
        />
      )}
    </>
  );
}
