"use client";

import { useState } from "react";
import type { TitularRowOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import {
  useAddPassengerToBooking,
  useQuickRemovePassenger,
  useRemovePendingSlot,
} from "@/features/tour-dashboard/hooks/useTourDashboard";
import {
  useCancelFullBooking,
  usePromoteTitular,
} from "@/features/tour-dashboard/hooks/useBookingActions";
import type { BookingResolutionInput } from "@/features/tour-dashboard/schemas/booking-resolution.schema";
import { toTransferWhatsapp } from "@/features/tour-dashboard/utils/dashboard-travelers.util";
import type { Currency, PassengerRole } from "@/shared/constants/domain.constants";

export interface TransferTarget {
  bookingId: string;
  passengerId: string;
  role: PassengerRole;
  currentName: string;
  currentWhatsapp: string | null;
}

/** Pasajero por dar de baja; el titular trae a sus acompañantes para elegir al nuevo titular. */
export interface RemovalTarget {
  bookingId: string;
  passengerId: string;
  name: string;
  promoteCandidates?: Array<{ id: string; fullName: string; isMinor?: boolean }>;
}

/**
 * Acciones sobre el grupo de una reserva en el Centro de Control: agregar lugar, dar de baja a un
 * pasajero (el titular, tras promover a otro; sin acompañantes, cancelación total), liberar un
 * lugar pendiente y transferir un lugar. Única implementación para la
 * tabla de escritorio (`DashboardTravelerTable`) y las tarjetas del celular
 * (`MobilePassengersList`); los diálogos los dibuja `TravelerGroupDialogs`.
 */
export function useTravelerGroupActions(tourId: string) {
  const { mutate: addPassenger, isPending: isAdding } = useAddPassengerToBooking();
  const { mutate: removePassenger, isPending: isRemoving } = useQuickRemovePassenger();
  const { mutate: cancelFullBooking, isPending: isCancellingBooking } = useCancelFullBooking();
  const { mutateAsync: promoteTitular, isPending: isPromoting } = usePromoteTitular();
  const { mutateAsync: removePendingSlot, isPending: isRemovingGhost } = useRemovePendingSlot();

  const [titularToGrow, setTitularToGrow] = useState<TitularRowOutput | null>(null);
  const [passengerToRemove, setPassengerToRemove] = useState<RemovalTarget | null>(null);
  const [bookingToCancel, setBookingToCancel] = useState<TitularRowOutput | null>(null);
  const [slotToRelease, setSlotToRelease] = useState<{
    bookingId: string;
    titularName: string;
  } | null>(null);
  const [transferTarget, setTransferTarget] = useState<TransferTarget | null>(null);

  const confirmAddPassenger = (): void => {
    if (!titularToGrow) return;
    addPassenger(
      { bookingId: titularToGrow.bookingId, tourId },
      { onSuccess: () => setTitularToGrow(null) },
    );
  };

  const confirmRemovePassenger = (
    resolution: BookingResolutionInput,
    currency?: Currency,
  ): void => {
    if (!passengerToRemove) return;
    removePassenger(
      {
        bookingId: passengerToRemove.bookingId,
        passengerId: passengerToRemove.passengerId,
        tourId,
        resolution,
        currency,
      },
      { onSuccess: () => setPassengerToRemove(null) },
    );
  };

  const confirmCancelBooking = (resolution: BookingResolutionInput): void => {
    if (!bookingToCancel) return;
    cancelFullBooking(
      { bookingId: bookingToCancel.bookingId, tourId, resolution },
      { onSuccess: () => setBookingToCancel(null) },
    );
  };

  // Baja del titular: con acompañantes, primero se elige al nuevo titular; sin ellos, la baja es la
  // cancelación de la reserva completa.
  const openRemoveTitular = (titular: TitularRowOutput): void => {
    if (titular.companions.length === 0) {
      setBookingToCancel(titular);
      return;
    }
    setPassengerToRemove({
      bookingId: titular.bookingId,
      passengerId: titular.id,
      name: titular.fullName,
      promoteCandidates: titular.companions.map((companion) => ({
        id: companion.id,
        fullName: companion.fullName,
        isMinor: companion.isMinor,
      })),
    });
  };

  // Sin acompañante adulto a quien promover: se pasa a la cancelación total (mismo flujo que sin
  // acompañantes).
  const cancelBookingInstead = (titular: TitularRowOutput): void => {
    setPassengerToRemove(null);
    setBookingToCancel(titular);
  };

  const promoteToTitular = (travelerId: string): Promise<unknown> => {
    if (!passengerToRemove) return Promise.resolve();
    return promoteTitular({ bookingId: passengerToRemove.bookingId, travelerId, tourId });
  };

  // `ReleaseSlotDialog` espera la promesa: cierra al resolver y conserva el diálogo si falla.
  const confirmReleaseSlot = async (): Promise<void> => {
    if (!slotToRelease) return;
    await removePendingSlot({ bookingId: slotToRelease.bookingId });
  };

  return {
    isAdding,
    isRemoving,
    isCancellingBooking,
    isPromoting,
    isRemovingGhost,
    titularToGrow,
    passengerToRemove,
    bookingToCancel,
    slotToRelease,
    transferTarget,
    /** Tour de las acciones: el modal de transferencia lee sus puntos de abordaje. */
    tourId,
    openAddPassenger: (titular: TitularRowOutput) => setTitularToGrow(titular),
    closeAddPassenger: () => setTitularToGrow(null),
    confirmAddPassenger,
    openRemovePassenger: (bookingId: string, passengerId: string, name: string) =>
      setPassengerToRemove({ bookingId, passengerId, name }),
    openRemoveTitular,
    closeRemovePassenger: () => setPassengerToRemove(null),
    confirmRemovePassenger,
    promoteToTitular,
    cancelBookingInstead,
    closeCancelBooking: () => setBookingToCancel(null),
    confirmCancelBooking,
    openReleaseSlot: (bookingId: string, titularName: string) =>
      setSlotToRelease({ bookingId, titularName }),
    closeReleaseSlot: () => setSlotToRelease(null),
    confirmReleaseSlot,
    // La API manda "Sin teléfono" si no hay WhatsApp; el modal solo precarga 10 dígitos.
    openTransfer: (
      bookingId: string,
      passengerId: string,
      role: PassengerRole,
      currentName: string,
      whatsapp: string,
    ) =>
      setTransferTarget({
        bookingId,
        passengerId,
        role,
        currentName,
        currentWhatsapp: toTransferWhatsapp(whatsapp),
      }),
    closeTransfer: () => setTransferTarget(null),
  };
}

export type TravelerGroupActions = ReturnType<typeof useTravelerGroupActions>;
