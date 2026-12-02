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
  const {
    hotelName,
    totalRooms,
    assignedPassengersCount: assigned,
    assignedStaffCount: staff,
  } = targetHotel;
  const rooms = `${totalRooms} ${totalRooms === 1 ? "habitación" : "habitaciones"}`;
  const staffText =
    staff > 0 ? ` y ${staff} ${staff === 1 ? "lugar de staff" : "lugares de staff"}` : "";
  const description =
    assigned > 0
      ? `¿Eliminar ${hotelName}? Se borrarán ${rooms}${staffText} y ${assigned} ${assigned === 1 ? "pasajero volverá" : "pasajeros volverán"} a 'Pasajeros sin habitación'.`
      : staff > 0
        ? `¿Eliminar ${hotelName}? Se borrarán ${rooms} y ${staff} ${staff === 1 ? "lugar de staff quedará" : "lugares de staff quedarán"} sin cama.`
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
        assigned + staff > 0
          ? {
              isWarning: true,
              content:
                "Los pasajeros y el staff siguen en el tour: solo pierden su cama en este hotel.",
            }
          : {
              isWarning: false,
              content: "Este hotel no tiene pasajeros ni staff asignados actualmente.",
            }
      }
      confirmLabel="Sí, eliminar hotel"
    />
  );
}
