import type {
  FlattenedPassenger,
  VehicleOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { useIsSavingSeat } from "@/features/tour-dashboard/hooks/useTourSeats";
import { SeatMapCanvas } from "./SeatMapCanvas";
import { SeatPassengersPanel } from "./SeatPassengersPanel";
import { StaffSeatsSection } from "./StaffSeatsSection";
import { VehicleStatusBanner } from "./VehicleStatusBanner";

interface DesktopSeatingTabProps {
  tourId: string;
  vehicle: VehicleOutput | null | undefined;
  staffCapacity?: number;
  /** Pasajeros con derecho a asiento (`getSeatEligiblePassengers`), con asiento en vivo. */
  eligiblePassengers: FlattenedPassenger[];
  pendingSeatPassengerId: string | null;
  onSelectPassenger: (passengerId: string | null) => void;
  /** Modo "Asignar asiento a staff" (estado del contenedor, compartido con el celular). */
  isPickingStaffSeat: boolean;
  onPickingStaffSeatChange: (isPicking: boolean) => void;
  /** Sin acción en Modo Auditoría: no se puede cambiar el vehículo. */
  onChangeVehicleClick?: () => void;
  isAuditMode: boolean;
}

/** Pestaña "Croquis" del Centro de Control en escritorio: vehículo, mapa, staff y reservas. */
export function DesktopSeatingTab({
  tourId,
  vehicle,
  staffCapacity = 0,
  eligiblePassengers,
  pendingSeatPassengerId,
  onSelectPassenger,
  isPickingStaffSeat,
  onPickingStaffSeatChange,
  onChangeVehicleClick,
  isAuditMode,
}: DesktopSeatingTabProps) {
  const isSavingSeat = useIsSavingSeat(tourId);
  return (
    <div className="animate-in fade-in flex flex-col gap-4 duration-300 lg:flex-row">
      <div className="flex flex-1 flex-col gap-4">
        <VehicleStatusBanner vehicle={vehicle} onChangeVehicleClick={onChangeVehicleClick} />

        {vehicle?.layoutMap && (
          <div className="flex min-h-[500px] items-center justify-center overflow-auto rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <SeatMapCanvas
              tourId={tourId}
              layoutMap={vehicle.layoutMap}
              activePassengers={eligiblePassengers}
              selectedPassengerId={pendingSeatPassengerId}
              onSelectedPassengerChange={onSelectPassenger}
              staffCapacity={staffCapacity}
              readOnly={isAuditMode}
              isPickingStaffSeat={isPickingStaffSeat}
              onPickingStaffSeatChange={onPickingStaffSeatChange}
            />
          </div>
        )}
      </div>

      {vehicle?.layoutMap && (
        <div className="w-full shrink-0 lg:w-80">
          <SeatPassengersPanel
            passengers={eligiblePassengers}
            onSelectPassenger={isAuditMode ? undefined : onSelectPassenger}
            selectedPassengerId={pendingSeatPassengerId}
            isSaving={isSavingSeat}
            staffSection={
              <StaffSeatsSection
                tourId={tourId}
                layoutMap={vehicle.layoutMap}
                staffCapacity={staffCapacity}
                readOnly={isAuditMode}
                isPicking={isPickingStaffSeat}
                onPickingChange={onPickingStaffSeatChange}
              />
            }
          />
        </div>
      )}
    </div>
  );
}
