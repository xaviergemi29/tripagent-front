"use client";

import {
  ShieldAlert,
  RefreshCcw,
  Trash2,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import {
  useTourSeats,
  useUpdateSeat,
  SeatInfo,
} from "@/features/tour-dashboard/hooks/useTourSeats";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { getInitials } from "@/shared/utils/travelers-helpers";
import {
  getSeatConflictCopy,
  getSeatConflictType,
  isSeatConflictError,
  type SeatConflict,
} from "@/features/tour-dashboard/utils/seat-conflict.util";
import { getStaffSeatSummary } from "@/features/tour-dashboard/utils/staff-seats.util";
import { cn } from "@/lib/utils";
import type { LayoutMap } from "@/features/vehicles/schemas/vehicle.schema";
import { parseVehicleLayout } from "@/features/vehicles/utils/vehicle-layout.util";
import {
  VehicleLayoutGrid,
  type LayoutSeat,
} from "@/features/vehicles/components/VehicleLayoutGrid";

interface Passenger {
  id: string;
  fullName: string;
  bookingId: string;
}

interface SeatMapCanvasProps {
  tourId: string;
  layoutMap: LayoutMap;
  activePassengers: Passenger[];
  /**
   * Pasajero que se está acomodando. Lo controla el contenedor (el mismo estado que resalta
   * "Faltan por acomodar"); hasta el 2026-11-16 el croquis guardaba una copia sincronizada con un
   * efecto y volver a elegir al mismo pasajero no lo seleccionaba.
   */
  selectedPassengerId?: string | null;
  onSelectedPassengerChange?: (passengerId: string | null) => void;
  /** Lugares de staff del tour: tope de asientos de staff (croquis + bloqueos). La API lo valida. */
  staffCapacity?: number;
  /**
   * Modo Auditoría (tour finalizado, pausado o cancelado; decisión del PM, 2026-11-14): el croquis
   * solo se consulta. No se asignan, mueven, liberan ni bloquean asientos.
   */
  readOnly?: boolean;
  /**
   * Modo "Asignar asiento a staff" (lo controla el contenedor, compartido con la lista): tocar un
   * asiento libre lo bloquea para staff y sale del modo.
   */
  isPickingStaffSeat?: boolean;
  onPickingStaffSeatChange?: (isPicking: boolean) => void;
}

const SEAT_BASE =
  "relative flex h-full w-full flex-col items-center justify-center rounded-lg border-2 transition-all active:scale-95";

/** Etiqueta de esquina con el número de asiento. */
function SeatCornerLabel({ label }: { label: string }) {
  return (
    <span className="absolute top-0.5 left-1 text-[8px] font-bold opacity-75 sm:top-1 sm:left-1.5 sm:text-[9px]">
      {label}
    </span>
  );
}

export function SeatMapCanvas({
  tourId,
  layoutMap,
  activePassengers,
  selectedPassengerId = null,
  onSelectedPassengerChange,
  staffCapacity = 0,
  readOnly = false,
  isPickingStaffSeat = false,
  onPickingStaffSeatChange,
}: SeatMapCanvasProps) {
  const {
    data: seatsData,
    isError: seatsFailed,
    refetch: refetchSeats,
    isFetching: isFetchingSeats,
  } = useTourSeats(tourId);
  const assignedSeats = seatsData ?? [];
  const { mutate: updateSeat } = useUpdateSeat(tourId);
  // OBS-039: asiento que otro operador ocupó o bloqueó para staff mientras este croquis estaba
  // desactualizado. Pide confirmación antes de reemplazarlo (`force: true`).
  const [seatConflict, setSeatConflict] = useState<SeatConflict | null>(null);
  const [isForcingSeat, setIsForcingSeat] = useState(false);
  const seatConflictCopy = seatConflict ? getSeatConflictCopy(seatConflict) : null;

  const setSelectedPassengerId = (passengerId: string | null): void =>
    onSelectedPassengerChange?.(passengerId);

  const layout = parseVehicleLayout(layoutMap);
  const layoutSeats = layout.seats;
  const hasDriver = layout.items.some((item) => item.type === "DRIVER");
  const hasWc = layout.items.some((item) => item.type === "WC");
  const layoutLabels = new Set(layoutSeats.map((seat) => seat.label));

  const getSeatInfo = (label: string): SeatInfo | undefined =>
    assignedSeats.find((s) => s.seatLabel === label);

  // Mismo tope que la API: bloqueos de staff ≤ lugares de staff del tour.
  const staffSummary = getStaffSeatSummary(layoutMap, assignedSeats, staffCapacity);
  const canBlockMore = staffSummary.canBlockMore;

  // Asignaciones con una etiqueta que no existe en este croquis (p. ej. de un croquis anterior):
  // se listan para que nunca queden ocultas y el operador pueda liberarlas.
  const orphanSeats = assignedSeats.filter(
    (seat) => seat.status === "ASSIGNED" && !layoutLabels.has(seat.seatLabel),
  );

  // Reserva el asiento para chofer, guía o coordinador; deja de estar disponible para pasajeros.
  const handleBlockSeat = (seatLabel: string): void => {
    updateSeat({ seatLabel, status: "BLOCKED", passengerId: null });
  };

  const handleUnblockSeat = (seatLabel: string): void => {
    updateSeat({ seatLabel, status: "AVAILABLE", passengerId: null });
  };

  const handleEmptySeatClick = (seatLabel: string): void => {
    if (!selectedPassengerId) {
      toast.info("Selecciona primero a un pasajero de la lista.");
      return;
    }
    // El asiento se pinta al instante (actualización optimista de `useUpdateSeat`), pero el aviso
    // de éxito espera a que la API lo confirme; si lo rechaza, el hook revierte y avisa el error.
    const passengerName = activePassengers.find((p) => p.id === selectedPassengerId)?.fullName;
    const passengerId = selectedPassengerId;
    updateSeat(
      { seatLabel, status: "ASSIGNED", passengerId, passengerName },
      {
        onSuccess: () => toast.success(`✅ Asiento ${seatLabel} asignado.`),
        onError: (error) => {
          if (!isSeatConflictError(error)) return;
          // El hook ya revirtió y recargó el croquis. El pasajero sigue pendiente de asiento: así
          // "Elegir otro asiento" deja tocar otro lugar libre de inmediato.
          setSelectedPassengerId(passengerId);
          setSeatConflict({
            seatLabel,
            passengerId,
            targetPassengerName: passengerName ?? "el pasajero",
            conflictType: getSeatConflictType(error),
            ...(error.occupantName && { occupantName: error.occupantName }),
          });
        },
      },
    );
    setSelectedPassengerId(null);
  };

  const handleConfirmSeatConflict = (): void => {
    if (!seatConflict) return;
    const conflict = seatConflict;
    setIsForcingSeat(true);
    updateSeat(
      {
        seatLabel: conflict.seatLabel,
        status: "ASSIGNED",
        passengerId: conflict.passengerId,
        passengerName: conflict.targetPassengerName,
        force: true,
      },
      {
        onSuccess: () => {
          toast.success(getSeatConflictCopy(conflict).successMessage);
          setSelectedPassengerId(null);
        },
        onSettled: () => {
          setIsForcingSeat(false);
          setSeatConflict(null);
        },
      },
    );
  };

  const handleRemoveSeat = (seatLabel: string): void => {
    updateSeat(
      { seatLabel, status: "AVAILABLE", passengerId: null },
      { onSuccess: () => toast.success("🗑️ Pasajero regresado a la lista de espera.") },
    );
  };

  const handleChangeSeat = (passengerId: string): void => {
    setSelectedPassengerId(passengerId);
    toast.info("Toca un asiento vacío para reubicarlo.");
  };

  const renderSeat = (seat: LayoutSeat) => {
    const { label: seatLabel } = seat;

    const info = getSeatInfo(seatLabel);
    const isBlocked = info?.status === "BLOCKED";
    const isAssigned = info?.status === "ASSIGNED";

    // Solo consulta: el mismo dibujo, sin menús ni acciones.
    if (readOnly) {
      const passengerName = isAssigned ? info?.passenger?.fullName : undefined;
      return (
        <div
          title={
            passengerName
              ? `Asiento ${seatLabel} · ${passengerName}`
              : isBlocked
                ? `Asiento ${seatLabel} · Bloqueado / Staff`
                : `Asiento ${seatLabel} · Libre`
          }
          aria-label={
            passengerName
              ? `Asiento ${seatLabel}, ${passengerName}`
              : isBlocked
                ? `Asiento ${seatLabel} bloqueado para staff`
                : `Asiento ${seatLabel} libre`
          }
          className={cn(
            SEAT_BASE,
            "cursor-default active:scale-100",
            passengerName
              ? "border-indigo-600 bg-indigo-500 text-white"
              : isBlocked
                ? "border-red-300 bg-red-50 text-red-400"
                : "border-slate-300 bg-white text-slate-400",
          )}
        >
          {passengerName ? (
            <>
              <SeatCornerLabel label={seatLabel} />
              <span className="mt-1 text-xs font-black tracking-widest sm:text-sm">
                {getInitials(passengerName)}
              </span>
            </>
          ) : isBlocked ? (
            <>
              <SeatCornerLabel label={seatLabel} />
              <ShieldAlert className="h-4 w-4 sm:h-5 sm:w-5" />
            </>
          ) : (
            <span className="text-xs font-bold sm:text-sm">{seatLabel}</span>
          )}
        </div>
      );
    }

    // Guardándose (actualización optimista sin confirmar): ya se ve ocupado o bloqueado, con un
    // indicador de carga y sin menú, hasta que la API responda (si lo rechaza, vuelve a como estaba).
    if (info?.isPending) {
      const pendingName = isAssigned ? info.passenger?.fullName : undefined;
      return (
        <div
          role="status"
          aria-busy="true"
          aria-label={`Asiento ${seatLabel}: guardando${pendingName ? ` a ${pendingName}` : ""}…`}
          title={`Asiento ${seatLabel} · Guardando…`}
          className={cn(
            SEAT_BASE,
            "cursor-wait active:scale-100",
            isAssigned
              ? "border-indigo-400 bg-indigo-400/90 text-white"
              : "border-red-200 bg-red-50/70 text-red-300",
          )}
        >
          <SeatCornerLabel label={seatLabel} />
          <Loader2 className="mt-1 h-4 w-4 animate-spin sm:h-5 sm:w-5" />
        </div>
      );
    }

    if (isAssigned && info?.passenger) {
      return (
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <DropdownMenu>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label={`Asiento ${seatLabel}, ${info.passenger.fullName}`}
                    className={cn(
                      SEAT_BASE,
                      "border-indigo-600 bg-indigo-500 text-white shadow-md",
                    )}
                  >
                    <SeatCornerLabel label={seatLabel} />
                    <span className="mt-1 text-xs font-black tracking-widest sm:text-sm">
                      {getInitials(info.passenger.fullName)}
                    </span>
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>

              <TooltipContent
                side="top"
                className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
              >
                <p>{info.passenger.fullName}</p>
                <span className="text-[10px] text-indigo-300">Asiento {seatLabel}</span>
              </TooltipContent>

              <DropdownMenuContent align="center" className="w-56">
                <DropdownMenuLabel className="text-xs font-normal text-slate-500">
                  Pasajero:{" "}
                  <strong className="block text-sm text-slate-900">
                    {info.passenger.fullName}
                  </strong>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onClick={() => handleChangeSeat(info.passenger!.id)}
                  className="cursor-pointer"
                >
                  <RefreshCcw className="mr-2 h-4 w-4 text-slate-500" /> Mover de asiento
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleRemoveSeat(seatLabel)}
                  className="cursor-pointer text-red-600 focus:bg-red-50 focus:text-red-700"
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Quitar asiento
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Tooltip>
        </TooltipProvider>
      );
    }

    if (isBlocked) {
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              title={`Asiento ${seatLabel} · Bloqueado / Staff`}
              aria-label={`Asiento ${seatLabel} bloqueado para staff`}
              className={cn(SEAT_BASE, "cursor-pointer border-red-300 bg-red-50 text-red-400")}
            >
              <SeatCornerLabel label={seatLabel} />
              <ShieldAlert className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-56">
            <DropdownMenuLabel className="text-xs font-normal text-slate-500">
              Asiento {seatLabel}
              <strong className="block text-sm text-slate-900">Bloqueado / Staff</strong>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handleUnblockSeat(seatLabel)}
              className="cursor-pointer"
            >
              <ShieldOff className="mr-2 h-4 w-4 text-slate-500" /> Liberar asiento
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    }

    // Modo staff: tocar un asiento libre lo reserva al staff.
    if (isPickingStaffSeat && canBlockMore) {
      return (
        <button
          onClick={() => {
            updateSeat(
              { seatLabel, status: "BLOCKED", passengerId: null },
              { onSuccess: () => toast.success(`Asiento ${seatLabel} reservado para staff.`) },
            );
            onPickingStaffSeatChange?.(false);
          }}
          title="Disponible para staff"
          aria-label={`Reservar asiento ${seatLabel} para staff`}
          className={cn(
            SEAT_BASE,
            "cursor-pointer border-dashed border-red-400 bg-red-50/40 text-slate-500 hover:border-red-500",
          )}
        >
          <span className="text-xs font-bold sm:text-sm">{seatLabel}</span>
        </button>
      );
    }

    // Con un pasajero seleccionado, tocar un asiento libre lo asigna directamente.
    if (selectedPassengerId) {
      return (
        <button
          onClick={() => handleEmptySeatClick(seatLabel)}
          title="Disponible"
          aria-label={`Asiento ${seatLabel} libre`}
          className={cn(
            SEAT_BASE,
            "cursor-pointer border-dashed border-indigo-400 bg-indigo-50/50 text-slate-400 hover:border-indigo-500",
          )}
        >
          <span className="text-xs font-bold sm:text-sm">{seatLabel}</span>
        </button>
      );
    }

    // Sin pasajero seleccionado: menú para reservar el asiento al staff.
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            title="Disponible"
            aria-label={`Asiento ${seatLabel} libre`}
            className={cn(
              SEAT_BASE,
              "cursor-pointer border-slate-300 bg-white text-slate-400 hover:border-indigo-400",
            )}
          >
            <span className="text-xs font-bold sm:text-sm">{seatLabel}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-64">
          <DropdownMenuLabel className="text-xs font-normal text-slate-500">
            Asiento {seatLabel}
            <strong className="block text-sm text-slate-900">Disponible</strong>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!canBlockMore}
            onClick={() => handleBlockSeat(seatLabel)}
            className="cursor-pointer"
          >
            <ShieldCheck className="mr-2 h-4 w-4 text-red-500" /> Bloquear para staff
          </DropdownMenuItem>
          {!canBlockMore && (
            <p className="px-2 pb-1.5 text-[11px] leading-snug text-slate-500">
              {staffCapacity === 0
                ? "Este tour no tiene lugares de staff. Auméntalos al editar el tour."
                : staffCapacity === 1
                  ? "Ya está ocupado el lugar de staff del tour."
                  : `Ya están ocupados los ${staffCapacity} lugares de staff del tour.`}
            </p>
          )}
          <DropdownMenuSeparator />
          <p className="flex items-start gap-2 px-2 py-1.5 text-[11px] leading-snug text-slate-500">
            <UserPlus className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Para sentar a un pasajero, selecciónalo primero en &quot;Faltan por acomodar&quot;.
          </p>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  // Sin los asientos no se dibuja el croquis: con la lista vacía todos se verían libres y, como la
  // API reasigna un asiento ocupado sin avisar, el operador podía quitarle el lugar a otro pasajero
  // o borrar un bloqueo de staff (2026-11-16). Mientras carga tampoco se permite asignar.
  if (!seatsData) {
    return seatsFailed ? (
      <QueryErrorState
        resourceArticle="los"
        resourceName="asientos"
        onRetry={() => void refetchSeats()}
        isRetrying={isFetchingSeats}
      />
    ) : (
      <div className="flex min-h-[260px] items-center justify-center" aria-busy="true">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <span className="sr-only">Cargando asientos…</span>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-3">
      {/* Resumen de staff: asientos bloqueados frente a los lugares de staff del tour */}
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-slate-600">
        <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
        <span>
          Staff asignado: <strong className="text-slate-900">{staffSummary.assigned}</strong> de{" "}
          <strong className="text-slate-900">{staffCapacity}</strong>
          {staffCapacity > 0 && !canBlockMore && (
            <span className="ml-1 font-semibold text-emerald-700">· Completo</span>
          )}
        </span>
        {readOnly ? (
          <span className="text-slate-400">· Solo consulta (Modo Auditoría)</span>
        ) : isPickingStaffSeat && canBlockMore ? (
          <span className="font-semibold text-red-600">
            · Toca un asiento libre para reservarlo al staff
          </span>
        ) : null}
      </div>

      {orphanSeats.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            {orphanSeats.length} pasajero(s) tienen un asiento que no existe en este vehículo.
            {!readOnly && " Libéralos para volver a acomodarlos."}
          </p>
          <ul className="flex flex-wrap gap-2">
            {orphanSeats.map((seat) => (
              <li
                key={seat.seatLabel}
                className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-2 py-1"
              >
                <span>
                  {seat.passenger?.fullName ?? "Pasajero"} · {seat.seatLabel}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSeat(seat.seatLabel)}
                    className="font-semibold text-amber-700 underline hover:text-amber-900"
                  >
                    Liberar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* EL LIENZO (CANVAS) */}
      <div className="flex justify-center overflow-x-auto rounded-xl border bg-slate-50 p-3 sm:p-6">
        <VehicleLayoutGrid layoutMap={layoutMap} renderSeat={renderSeat} />
      </div>

      {seatConflictCopy && (
        <ConfirmDialog
          isOpen
          onOpenChange={(open) => {
            if (!open && !isForcingSeat) setSeatConflict(null);
          }}
          title={seatConflictCopy.title}
          description={seatConflictCopy.description}
          confirmText={seatConflictCopy.confirmText}
          cancelText="Elegir otro asiento"
          onConfirm={handleConfirmSeatConflict}
          closeOnConfirm={false}
          isLoading={isForcingSeat}
          confirmVariant="indigo"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
      )}

      {/* Leyenda compartida (escritorio y móvil) */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] font-medium text-slate-600">
        <LegendItem className="border border-slate-300 bg-white" label="Disponible" />
        <LegendItem className="bg-indigo-500" label="Asignado" />
        <LegendItem className="border border-red-300 bg-red-100" label="Bloqueado (staff)" />
        {hasDriver && <LegendItem className="bg-slate-800" label="Chofer (no es asiento)" />}
        {hasWc && (
          <LegendItem className="border border-dashed border-sky-300 bg-sky-50" label="WC" />
        )}
      </div>
    </div>
  );
}

function LegendItem({ className, label }: { className: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={cn("h-3 w-3 rounded", className)} />
      <span>{label}</span>
    </div>
  );
}
