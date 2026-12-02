import type { TargetBedDeletion } from "../../schemas/lodging.schema";
import { DeleteLodgingDialog } from "./DeleteLodgingDialog";

interface DeleteBedModalProps {
  targetBed: TargetBedDeletion | null;
  onClose: () => void;
  onConfirm: (target: TargetBedDeletion) => void;
  isDeleting?: boolean;
}

/** Confirma la eliminación de una cama; se abre mientras haya una cama objetivo. */
export function DeleteBedModal({
  targetBed,
  onClose,
  onConfirm,
  isDeleting = false,
}: DeleteBedModalProps) {
  if (!targetBed) return null;
  const { assignedPassengers, slotsCount, bedName, staffCount } = targetBed;
  const staffLabel = staffCount === 1 ? "Staff" : `${staffCount} lugares de staff`;
  const names = [
    ...assignedPassengers.map((passenger) => passenger.fullName),
    ...(staffCount > 0 ? [staffLabel] : []),
  ].join(" y ");
  const affected = assignedPassengers.length + staffCount;

  return (
    <DeleteLodgingDialog
      isOpen
      onClose={onClose}
      onConfirm={() => onConfirm(targetBed)}
      isDeleting={isDeleting}
      title={`¿Eliminar la ${bedName}?`}
      description={
        <>
          Se eliminará la {bedName} ({slotsCount} {slotsCount === 1 ? "lugar" : "lugares"}) de{" "}
          <strong className="font-semibold text-slate-900">{targetBed.roomName}</strong>. La
          capacidad de la habitación se reducirá en {slotsCount}{" "}
          {slotsCount === 1 ? "lugar" : "lugares"}.
        </>
      }
      callout={
        affected > 0
          ? {
              isWarning: true,
              content: (
                <>
                  <strong className="font-semibold">{names}</strong>{" "}
                  {affected === 1
                    ? "quedará sin cama asignada y regresará"
                    : "quedarán sin cama asignada y regresarán"}{" "}
                  automáticamente a{" "}
                  <span className="font-medium">
                    &quot;
                    {assignedPassengers.length > 0 ? "Pasajeros sin habitación" : "Staff del tour"}
                    &quot;
                  </span>
                  .
                </>
              ),
            }
          : {
              isWarning: false,
              content: "Esta cama está libre, por lo que ningún pasajero se verá afectado.",
            }
      }
      confirmLabel="Sí, eliminar cama"
    />
  );
}
