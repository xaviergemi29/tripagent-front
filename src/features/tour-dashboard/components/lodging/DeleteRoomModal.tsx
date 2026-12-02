import type { TargetRoomDeletion } from "../../schemas/lodging.schema";
import { DeleteLodgingDialog } from "./DeleteLodgingDialog";

interface DeleteRoomModalProps {
  targetRoom: TargetRoomDeletion | null;
  onClose: () => void;
  onConfirm: (target: TargetRoomDeletion) => void;
  isDeleting?: boolean;
}

/** Confirma la eliminación de una habitación; se abre mientras haya una habitación objetivo. */
export function DeleteRoomModal({
  targetRoom,
  onClose,
  onConfirm,
  isDeleting = false,
}: DeleteRoomModalProps) {
  if (!targetRoom) return null;
  const count = targetRoom.assignedPassengersCount;
  const staff = targetRoom.assignedStaffCount;

  return (
    <DeleteLodgingDialog
      isOpen
      onClose={onClose}
      onConfirm={() => onConfirm(targetRoom)}
      isDeleting={isDeleting}
      title={`¿Eliminar ${targetRoom.roomName}?`}
      description={
        <>
          Se eliminará la habitación y sus{" "}
          <strong className="font-semibold text-slate-900">
            {targetRoom.totalBeds} {targetRoom.totalBeds === 1 ? "lugar" : "lugares"}
          </strong>{" "}
          de la disponibilidad de este hotel.
        </>
      }
      callout={
        count + staff > 0
          ? {
              isWarning: true,
              content: (
                <>
                  Hay{" "}
                  <strong className="font-semibold">
                    {[
                      count > 0
                        ? `${count} ${count === 1 ? "pasajero asignado" : "pasajeros asignados"}`
                        : null,
                      staff > 0
                        ? `${staff} ${staff === 1 ? "lugar de staff" : "lugares de staff"}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" y ")}
                  </strong>{" "}
                  en este cuarto.{" "}
                  {count > 0
                    ? "Los pasajeros regresarán automáticamente a "
                    : "El staff volverá a su cupo por asignar."}
                  {count > 0 && (
                    <span className="font-medium">&quot;Pasajeros sin habitación&quot;</span>
                  )}
                  {count > 0 && "."}
                </>
              ),
            }
          : {
              isWarning: false,
              content: "Esta habitación no tiene pasajeros ni staff asignados actualmente.",
            }
      }
      confirmLabel="Sí, eliminar habitación"
    />
  );
}
