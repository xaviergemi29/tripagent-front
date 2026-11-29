"use client";

import { useState } from "react";
import { Bus, ChevronRight, Loader2, RefreshCw, ShieldPlus, Users, X } from "lucide-react";
import { useIsSavingSeat } from "@/features/tour-dashboard/hooks/useTourSeats";
import { SeatMapCanvas } from "@/features/tour-dashboard/components/seating/SeatMapCanvas";
import { SeatGroupCard } from "@/features/tour-dashboard/components/seating/SeatGroupCard";
import { StaffSeatsSection } from "@/features/tour-dashboard/components/seating/StaffSeatsSection";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { groupSeatPassengers } from "../../utils/booking-group.util";
import type { FlattenedPassenger, VehicleOutput } from "../../schemas/tour-dashboard.schema";
import { BookingGroupMarker } from "../booking-group/BookingGroupMarker";

interface VehicleAssignedViewProps {
  tourId: string;
  vehicle: VehicleOutput;
  assignedSeatsCount: number;
  staffCapacity: number;
  /** Pasajeros con derecho a asiento, con su asiento en vivo. */
  allEligiblePassengers: FlattenedPassenger[];
  pendingSeatPassengerId: string | null;
  isPickingStaffSeat?: boolean;
  onPickingStaffSeatChange?: (isPicking: boolean) => void;
  /** Sin acciones = Modo Auditoría: sin cambiar vehículo ni acomodar pasajeros. */
  onChangeVehicleClick?: () => void;
  onSelectPassenger?: (id: string | null) => void;
}

const CROQUIS_ID = "mobile-seat-map";

/**
 * Asientos en el celular: el croquis queda siempre a la vista y la lista de reservas se abre en una
 * hoja inferior (filas grandes para el pulgar). Al elegir a alguien, la hoja se cierra, una barra fija
 * dice a quién se está sentando y la pantalla baja al croquis.
 */
export function VehicleAssignedView({
  tourId,
  vehicle,
  assignedSeatsCount,
  staffCapacity,
  allEligiblePassengers,
  pendingSeatPassengerId,
  isPickingStaffSeat = false,
  onPickingStaffSeatChange,
  onChangeVehicleClick,
  onSelectPassenger,
}: VehicleAssignedViewProps) {
  const { passenger: capacity } = vehicle.capacity;
  const isSavingSeat = useIsSavingSeat(tourId);
  const [isListOpen, setIsListOpen] = useState(false);
  const readOnly = !onSelectPassenger;

  const groups = groupSeatPassengers(allEligiblePassengers);
  const pendingGroups = groups.filter((group) => group.seatedCount < group.passengers.length);
  const pendingCount = allEligiblePassengers.filter((passenger) => !passenger.seatNumber).length;
  const selectedPassenger = allEligiblePassengers.find((p) => p.id === pendingSeatPassengerId);

  const scrollToCroquis = (): void =>
    document.getElementById(CROQUIS_ID)?.scrollIntoView?.({ behavior: "smooth", block: "center" });

  const choosePassenger = (passengerId: string | null): void => {
    onSelectPassenger?.(passengerId);
    if (passengerId) {
      setIsListOpen(false);
      scrollToCroquis();
    }
  };

  const changeStaffPicking = (isPicking: boolean): void => {
    onPickingStaffSeatChange?.(isPicking);
    if (isPicking) scrollToCroquis();
  };

  return (
    <div className="animate-in fade-in flex flex-col gap-4 duration-300">
      {/* Resumen de la Unidad */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <Bus className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-slate-900">{vehicle.name}</span>
            <span className="text-xs font-medium text-slate-500">
              {assignedSeatsCount} ocupados de {capacity}
            </span>
            {isSavingSeat && (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600"
              >
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                Guardando…
              </span>
            )}
          </div>
        </div>
        {onChangeVehicleClick && (
          <button
            type="button"
            aria-label="Cambiar vehículo"
            onClick={onChangeVehicleClick}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 active:scale-95"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cambiar</span>
          </button>
        )}
      </div>

      {/* Barra fija: a quién se está sentando (o modo staff) */}
      {(selectedPassenger || isPickingStaffSeat) && (
        <div
          role="status"
          className="sticky top-2 z-20 flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-600 p-3 text-white shadow-lg"
        >
          {selectedPassenger ? (
            <BookingGroupMarker
              bookingId={selectedPassenger.bookingId}
              holderName={
                groups.find((group) => group.bookingId === selectedPassenger.bookingId)
                  ?.holderName ?? selectedPassenger.fullName
              }
              size="md"
            />
          ) : (
            <ShieldPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {selectedPassenger ? selectedPassenger.fullName : "Asiento para staff"}
            </p>
            <p className="text-xs text-indigo-100">Toca un asiento libre en el croquis</p>
          </div>
          <button
            type="button"
            onClick={() =>
              selectedPassenger ? onSelectPassenger?.(null) : onPickingStaffSeatChange?.(false)
            }
            aria-label="Cancelar selección"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Reservas: resumen + hoja inferior */}
      {groups.length > 0 && (
        <section
          aria-label="Pasajeros por reserva"
          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <p className="flex-1 text-sm font-semibold text-slate-900">
              {pendingCount > 0 ? `Faltan por acomodar: ${pendingCount}` : "Todos tienen asiento"}
            </p>
            <span className="text-xs text-slate-500">
              {groups.length} {groups.length === 1 ? "reserva" : "reservas"}
            </span>
          </div>
          {pendingGroups.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Reservas pendientes">
              {pendingGroups.slice(0, 4).map((group) => (
                <li
                  key={group.bookingId}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 pr-2.5 pl-0.5 text-xs text-slate-700"
                >
                  <BookingGroupMarker bookingId={group.bookingId} holderName={group.holderName} />
                  <span className="truncate">{group.holderName.split(" ")[0]}</span>
                  <span className="font-semibold text-slate-500">
                    {group.seatedCount}/{group.passengers.length}
                  </span>
                </li>
              ))}
              {pendingGroups.length > 4 && (
                <li className="self-center text-xs text-slate-500">+{pendingGroups.length - 4}</li>
              )}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setIsListOpen(true)}
            className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 text-sm font-semibold text-white active:scale-[0.99]"
          >
            {readOnly
              ? "Ver pasajeros por reserva"
              : pendingCount > 0
                ? "Elegir pasajero"
                : "Ver o mover pasajeros"}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      )}

      <StaffSeatsSection
        tourId={tourId}
        layoutMap={vehicle.layoutMap}
        staffCapacity={staffCapacity}
        readOnly={readOnly}
        isPicking={isPickingStaffSeat}
        onPickingChange={onPickingStaffSeatChange ? changeStaffPicking : undefined}
        density="touch"
      />

      {/* Croquis de Asientos */}
      <div
        id={CROQUIS_ID}
        className="flex scroll-mt-24 justify-center overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50/50 py-4 shadow-inner"
      >
        <SeatMapCanvas
          tourId={tourId}
          layoutMap={vehicle.layoutMap}
          activePassengers={allEligiblePassengers}
          selectedPassengerId={pendingSeatPassengerId}
          onSelectedPassengerChange={onSelectPassenger}
          staffCapacity={staffCapacity}
          readOnly={readOnly}
          isPickingStaffSeat={isPickingStaffSeat}
          onPickingStaffSeatChange={onPickingStaffSeatChange}
        />
      </div>

      <Sheet open={isListOpen} onOpenChange={setIsListOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl p-0">
          <SheetHeader className="border-b border-slate-100 px-4 pt-4 pb-3 text-left">
            <SheetTitle>Pasajeros por reserva</SheetTitle>
            <SheetDescription>
              {readOnly
                ? "Titular y acompañantes de cada reserva."
                : "Toca “Asignar” y después un asiento libre del croquis."}
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-3 overflow-y-auto px-4 pb-6">
            {groups.map((group) => (
              <SeatGroupCard
                key={group.bookingId}
                group={group}
                selectedPassengerId={pendingSeatPassengerId}
                onSelectPassenger={readOnly ? undefined : choosePassenger}
                density="touch"
              />
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
