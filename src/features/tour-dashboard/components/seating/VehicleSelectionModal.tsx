"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  Bus,
  Car,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
} from "lucide-react";
import {
  useAssignVehicleToTour,
  useVehicles,
} from "@/features/tour-dashboard/hooks/useTourDashboard";
import type { VehicleOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { cn } from "@/lib/utils";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { useTourSeats } from "@/features/tour-dashboard/hooks/useTourSeats";
import { useVehicleTemplates } from "@/features/vehicles/hooks/useVehicleTemplates";
import type { LayoutMap, VehicleCapacityOutput } from "@/features/vehicles/schemas/vehicle.schema";
import { getLayoutSeatLabels } from "@/features/vehicles/utils/vehicle-layout.util";
import { PreviewSeat, VehicleLayoutGrid } from "@/features/vehicles/components/VehicleLayoutGrid";
import {
  getVehicleOptionCapacityCheck,
  type VehicleCapacityCheck,
} from "@/features/tour-dashboard/utils/vehicle-capacity.util";
import { isApiError } from "@/lib/api-error";
import { CONFLICT_CODE } from "@/shared/constants/domain.constants";

interface VehicleSelectionModalProps {
  tourId: string;
  isOpen: boolean;
  onClose: () => void;
  /** Lugares apartados no cancelados (`metrics.occupancy.current`), con o sin anticipo. */
  occupiedSeats: number;
  /** Lugares de staff del tour (`staffCapacity`). */
  staffCapacity: number;
  /** Capacidad total guardada del tour (`maxCapacity`). */
  maxCapacity: number;
  assignedSeatsCount: number;
  currentVehicle?: VehicleOutput | null;
  onSuccess?: () => void;
}

/** Opción del selector: plantilla del catálogo o unidad anterior de la agencia. */
interface VehicleOption {
  key: string;
  target: { templateId: string } | { vehicleId: string };
  name: string;
  description?: string;
  layoutMap: LayoutMap;
  capacity: VehicleCapacityOutput;
  isCurrent: boolean;
}

export function VehicleSelectionModal({
  tourId,
  isOpen,
  onClose,
  occupiedSeats,
  staffCapacity,
  maxCapacity,
  assignedSeatsCount,
  currentVehicle,
  onSuccess,
}: VehicleSelectionModalProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // 409 de respaldo (datos desfasados): se muestra en línea, sin toast, y el modal sigue abierto.
  const [submitError, setSubmitError] = useState<string | null>(null);
  const templatesQuery = useVehicleTemplates();
  const vehiclesQuery = useVehicles();
  const { mutateAsync: assignVehicle, isPending: isSubmitting } = useAssignVehicleToTour();
  const seatsQuery = useTourSeats(tourId);
  const templates = templatesQuery.data ?? [];
  const vehicles = vehiclesQuery.data ?? [];
  const seats = seatsQuery.data ?? [];

  // Las tres consultas son necesarias: sin plantillas el catálogo saldría vacío y sin asientos la
  // vista previa diría que no se libera ninguno. Si alguna falló sin datos no se permite asignar
  // (2026-11-16; antes se mostraba un catálogo vacío o "no se libera ningún asiento").
  const loadQueries = [templatesQuery, vehiclesQuery, seatsQuery];
  const failedQuery = loadQueries.find((query) => query.isError && !query.data);
  const isLoadingData = !failedQuery && loadQueries.some((query) => !query.data);
  const retryLoad = (): void => {
    loadQueries.filter((query) => query.isError).forEach((query) => void query.refetch());
  };

  // Catálogo de TripAgent: la API reutiliza o crea la unidad de la agencia para la plantilla.
  const catalogOptions: VehicleOption[] = templates.map((template) => ({
    key: `template:${template.id}`,
    target: { templateId: template.id },
    name: template.name,
    description: template.description,
    layoutMap: template.layoutMap,
    capacity: template.capacity,
    isCurrent: !!currentVehicle?.templateId && currentVehicle.templateId === template.id,
  }));

  // Unidades de la agencia que no vienen de una plantilla activa (formato anterior o por API).
  // Se conservan para no romper tours que ya las usan.
  const legacyOptions: VehicleOption[] = vehicles
    .filter((vehicle) => !templates.some((template) => template.id === vehicle.templateId))
    .map((vehicle) => ({
      key: `vehicle:${vehicle.id}`,
      target: { vehicleId: vehicle.id },
      name: vehicle.name,
      layoutMap: vehicle.layoutMap,
      capacity: vehicle.capacity,
      isCurrent: currentVehicle?.id === vehicle.id,
    }));

  const allOptions = [...catalogOptions, ...legacyOptions];
  const selected = allOptions.find((option) => option.key === selectedKey);

  // Vista previa de lo que hará la API: libera los asientos y bloqueos cuya etiqueta no existe
  // en la nueva unidad y conserva los demás con la misma etiqueta.
  const newLabels = new Set(selected ? getLayoutSeatLabels(selected.layoutMap) : []);
  const seatsToRelease = selected
    ? seats.filter((seat) => seat.status === "ASSIGNED" && !newLabels.has(seat.seatLabel))
    : [];
  const blocksToRemove = selected
    ? seats.filter((seat) => seat.status === "BLOCKED" && !newLabels.has(seat.seatLabel))
    : [];

  // Candado de capacidad tour ↔ vehículo (la API manda y también responde 409): la unidad debe
  // cubrir los lugares ocupados + staff; si es menor que `maxCapacity`, la API lo ajusta.
  const getCheck = (option: VehicleOption): VehicleCapacityCheck =>
    getVehicleOptionCapacityCheck({
      passengerSeats: option.capacity.passenger,
      occupiedSeats,
      staffCapacity,
      maxCapacity,
    });

  const handleConfirmVehicle = async (): Promise<void> => {
    if (!selected) return;

    setSubmitError(null);
    try {
      // El toast de éxito y los errores genéricos los muestra el hook; el 409 por capacidad se
      // muestra en línea.
      await assignVehicle({ tourId, ...selected.target });
      onSuccess?.();
      onCloseModal();
    } catch (error) {
      // El modal se queda abierto para elegir otra unidad.
      if (isApiError(error) && error.code === CONFLICT_CODE.VEHICLE_CAPACITY_INSUFFICIENT) {
        setSubmitError(error.message);
      }
    }
  };

  const onCloseModal = (): void => {
    setSelectedKey(null);
    setSubmitError(null);
    onClose();
  };

  const title = currentVehicle ? "Cambiar vehículo del tour" : "Asignar vehículo al tour";
  const confirmText = currentVehicle ? "Confirmar cambio" : "Asignar vehículo";
  const selectedCheck = selected ? getCheck(selected) : null;
  const isSelectedBlocked = selectedCheck?.status === "BLOCKED";
  const isChange = !!currentVehicle && !!selected && !selected.isCurrent;
  const hasReleases = seatsToRelease.length > 0 || blocksToRemove.length > 0;

  const renderBlockedReason = (check: VehicleCapacityCheck) =>
    check.reason === "STAFF_ONLY"
      ? `No alcanza: el tour tiene ${staffCapacity} lugar(es) de staff configurados.`
      : `No alcanza: requiere ${occupiedSeats + staffCapacity} lugares (${occupiedSeats} ocupados + ${staffCapacity} staff).`;

  const renderOption = (option: VehicleOption) => {
    const isSelected = selectedKey === option.key;
    const check = getCheck(option);
    const isBlocked = check.status === "BLOCKED";
    const { total, passenger } = option.capacity;

    return (
      <button
        key={option.key}
        type="button"
        onClick={() => {
          setSelectedKey(option.key);
          setSubmitError(null);
        }}
        disabled={isSubmitting || isBlocked}
        className={cn(
          "relative flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all sm:p-4",
          isSelected
            ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600"
            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
          isBlocked &&
            "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60 hover:border-slate-200 hover:bg-slate-50",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
              isSelected ? "bg-indigo-100 text-indigo-600" : "bg-slate-100 text-slate-600",
            )}
          >
            {total > 20 ? <Bus className="h-5 w-5" /> : <Car className="h-5 w-5" />}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold text-slate-900">
              {option.name}
              {option.isCurrent && (
                <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase">
                  Actual
                </span>
              )}
            </span>
            <span className="text-xs text-slate-500">{passenger} pasajeros · chofer aparte</span>
            {check.status === "ADJUSTS" && (
              <span className="mt-1 w-fit rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <ArrowDownRight className="mr-0.5 inline h-3 w-3" />
                Ajusta cupo a {passenger}
              </span>
            )}
            {isBlocked && (
              <span className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {renderBlockedReason(check)}
              </span>
            )}
          </div>
        </div>
        {isBlocked ? (
          <Lock className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          isSelected && <CheckCircle2 className="h-5 w-5 shrink-0 text-indigo-600" />
        )}
      </button>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCloseModal()}>
      {/* `sm:max-w-3xl` reemplaza el `sm:max-w-sm` del DialogContent base: deja espacio a la
          vista previa del croquis sin scroll horizontal. */}
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-3xl overflow-x-hidden overflow-y-auto rounded-2xl p-4 sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Elige la unidad que operará este viaje. La capacidad física define el límite máximo de
            lugares.
          </DialogDescription>
        </DialogHeader>

        {currentVehicle && (
          <div className="mt-2 mb-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="text-slate-700">
              Vehículo actual:{" "}
              <span className="font-semibold">
                {currentVehicle.name} ({currentVehicle.capacity.passenger} pasajeros)
              </span>
            </p>
            <div className="flex justify-between gap-3 text-slate-500">
              <span>Capacidad del tour:</span>
              <span className="text-right font-semibold text-slate-800">
                {maxCapacity} ({staffCapacity} staff · {Math.max(0, maxCapacity - staffCapacity)} a
                la venta) · {occupiedSeats} ocupados
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Total de asientos ocupados:</span>
              <span className="font-semibold text-slate-800">{assignedSeatsCount}</span>
            </div>
          </div>
        )}

        <div className="grid gap-5 py-2 md:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="grid content-start gap-3">
            {failedQuery ? (
              <QueryErrorState
                variant="compact"
                resourceArticle="los"
                resourceName="vehículos"
                onRetry={retryLoad}
                isRetrying={loadQueries.some((query) => query.isFetching)}
              />
            ) : isLoadingData ? (
              <div className="flex flex-col items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              </div>
            ) : (
              <>
                <h4 className="text-sm font-medium text-slate-700">Catálogo TripAgent</h4>
                {catalogOptions.map(renderOption)}

                {legacyOptions.length > 0 && (
                  <>
                    <h4 className="mt-2 text-sm font-medium text-slate-700">
                      Unidades anteriores de tu agencia
                    </h4>
                    <p className="-mt-2 text-xs text-slate-500">
                      Croquis sin chofer ni staff, creados antes del catálogo. Se conservan para los
                      tours que ya los usan.
                    </p>
                    {legacyOptions.map(renderOption)}
                  </>
                )}
              </>
            )}
          </div>

          {/* Vista previa del croquis: columna fija en escritorio (sigue visible al recorrer la
              lista); debajo de la lista en celular, solo con una opción elegida. */}
          <aside
            className={cn(
              "flex-col items-center gap-3 self-start rounded-xl border border-slate-200 bg-slate-50 p-4 md:sticky md:top-0 md:flex",
              selected ? "flex" : "hidden",
            )}
          >
            {selected ? (
              <>
                <div className="text-center">
                  <p className="text-xs font-semibold text-slate-700">{selected.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {selected.capacity.passenger} pasajeros
                  </p>
                </div>
                <VehicleLayoutGrid
                  layoutMap={selected.layoutMap}
                  size="sm"
                  renderSeat={(seat) => <PreviewSeat seat={seat} />}
                />
              </>
            ) : (
              <p className="py-10 text-center text-xs leading-relaxed text-slate-500">
                Selecciona una plantilla para ver su croquis.
              </p>
            )}
          </aside>
        </div>

        {selectedCheck?.status === "ADJUSTS" && selectedCheck.newMaxCapacity !== undefined && (
          <div className="animate-in fade-in mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="leading-snug">
              La capacidad total del tour se ajustará de {maxCapacity} a{" "}
              {selectedCheck.newMaxCapacity} lugares ({selectedCheck.newMaxCapacity - staffCapacity}{" "}
              disponibles para venta + {staffCapacity} staff) para evitar sobreventa.
            </p>
          </div>
        )}

        {isChange && !isSelectedBlocked && hasReleases && (
          <div className="animate-in fade-in mt-4 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-sm text-blue-900">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            <p className="leading-snug">
              Al cambiar de unidad se conservarán los asientos compatibles y se liberarán{" "}
              {seatsToRelease.length} asiento(s) de pasajeros y {blocksToRemove.length} bloqueo(s)
              de staff que no existen en el nuevo croquis.
            </p>
          </div>
        )}

        {submitError && (
          <p
            role="alert"
            className="mt-4 flex items-start gap-1.5 text-sm font-medium text-rose-600"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {submitError}
          </p>
        )}

        <DialogFooter className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            onClick={onCloseModal}
            disabled={isSubmitting}
            className="order-2 h-11 w-full rounded-xl px-4 sm:order-1 sm:w-auto"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmVehicle}
            disabled={
              !selected ||
              isSubmitting ||
              isSelectedBlocked ||
              selected.isCurrent ||
              Boolean(failedQuery) ||
              isLoadingData
            }
            className="order-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700 sm:order-2 sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>{confirmText}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
