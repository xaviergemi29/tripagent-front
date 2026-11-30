import type { TargetHotelDeletion } from "../../schemas/lodging.schema";
import { DeleteLodgingDialog } from "./DeleteLodgingDialog";

interface DeleteHotelModalProps {
  targetHotel: TargetHotelDeletion | null;
  onClose: () => void;
  onConfirm: (target: TargetHotelDeletion) => void;
  isDeleting?: boolean;
}

/** Confirma la eliminación de un hotel con sus habitaciones; los pasajeros siguen en el tour. */
export function DeleteHotelModal({
  targetHotel,
  onClose,
  onConfirm,
  isDeleting = false,
}: DeleteHotelModalProps) {
  if (!targetHotel) return null;
  const { hotelName, totalRooms, assignedPassengersCount: assigned } = targetHotel;
  const rooms = `${totalRooms} ${totalRooms === 1 ? "habitación" : "habitaciones"}`;
  const description =
    assigned > 0
      ? `¿Eliminar ${hotelName}? Se borrarán ${rooms} y ${assigned} ${assigned === 1 ? "pasajero volverá" : "pasajeros volverán"} a 'Pasajeros sin habitación'.`
      : `¿Eliminar ${hotelName}? Se borrarán también ${totalRooms === 1 ? "su" : "sus"} ${rooms} ${totalRooms === 1 ? "registrada" : "registradas"}.`;

  return (
    <DeleteLodgingDialog
      isOpen
      onClose={onClose}
      onConfirm={() => onConfirm(targetHotel)}
      isDeleting={isDeleting}
      title="Eliminar hotel"
      description={description}
      callout={
        assigned > 0
          ? {
              isWarning: true,
              content: "Los pasajeros siguen en el tour: solo pierden su cama en este hotel.",
            }
          : {
              isWarning: false,
              content: "Este hotel no tiene pasajeros asignados actualmente.",
            }
      }
      confirmLabel="Sí, eliminar hotel"
    />
  );
}
