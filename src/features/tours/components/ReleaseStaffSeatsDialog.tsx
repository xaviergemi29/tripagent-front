"use client";

import { useState } from "react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { StaffAllocationsConflict } from "@/lib/staff-allocations";

interface ReleaseStaffSeatsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Reenvía el PATCH con `releaseStaffSeats` y `releaseStaffLodgingSlots`. */
  onConfirm: (release: {
    seatLabels: string[];
    lodgingSlots: { roomId: string; slotIndex: number }[];
  }) => void;
  isSaving: boolean;
  /** Lo que sobra de staff (409 `STAFF_ALLOCATIONS_EXCEED_CAPACITY`). */
  allocations: StaffAllocationsConflict;
}

interface Option {
  key: string;
  /** Texto visible. */
  label: string;
  /** Nombre accesible. */
  ariaLabel: string;
}

const naturalCompare = (a: string, b: string): number =>
  a.localeCompare(b, "es", { numeric: true });

const sortLabels = (labels: string[]): string[] => [...labels].sort(naturalCompare);

const countText = (count: number, singular: string, plural: string): string =>
  `${count} ${count === 1 ? singular : plural}`;

/** Selección con tope exacto: con 1 por elegir, otra opción reemplaza; con varias, no pasa del tope. */
function toggleSelection(current: string[], key: string, required: number): string[] {
  if (current.includes(key)) return current.filter((item) => item !== key);
  if (required === 1) return [key];
  return current.length >= required ? current : [...current, key];
}

function getStatusText(
  selectedCount: number,
  required: number,
  noun: [string, string],
  complete: string,
): string {
  const [singular, plural] = noun;
  if (selectedCount === 0) {
    return `Elige ${countText(required, singular, plural)} para continuar.`;
  }
  const missing = required - selectedCount;
  if (missing > 0) {
    return missing === 1
      ? `Falta elegir 1 ${singular} más.`
      : `Faltan elegir ${missing} ${plural} más.`;
  }
  return complete;
}

interface SelectionGroupProps {
  title: string;
  note?: string;
  options: Option[];
  required: number;
  selected: string[];
  onChange: (next: string[]) => void;
  statusText: string;
  isSaving: boolean;
  idPrefix: string;
  /** Rejilla compacta para asientos; lista de una columna para camas. */
  layout: "chips" | "list";
}

function SelectionGroup({
  title,
  note,
  options,
  required,
  selected,
  onChange,
  statusText,
  isSaving,
  idPrefix,
  layout,
}: SelectionGroupProps) {
  const isComplete = selected.length === required;
  return (
    <section aria-label={title} className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {note && <p className="text-sm text-slate-600">{note}</p>}
      <ul
        className={cn(
          "gap-2",
          layout === "chips" ? "grid grid-cols-3 sm:grid-cols-4" : "flex flex-col",
        )}
      >
        {options.map((option) => {
          const isChecked = selected.includes(option.key);
          // Con el tope alcanzado (varios por elegir) los demás se bloquean; con uno se reemplaza.
          const isLocked = !isChecked && required > 1 && isComplete;
          const id = `${idPrefix}-${option.key}`;
          return (
            <li key={option.key}>
              <label
                htmlFor={id}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors",
                  layout === "chips" && "justify-center",
                  isLocked && "cursor-not-allowed opacity-50",
                  isChecked
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                )}
              >
                <Checkbox
                  id={id}
                  checked={isChecked}
                  onCheckedChange={() => onChange(toggleSelection(selected, option.key, required))}
                  aria-label={option.ariaLabel}
                  disabled={isSaving || isLocked}
                />
                {option.label}
              </label>
            </li>
          );
        })}
      </ul>
      <p
        role="status"
        className={cn("text-xs font-medium", isComplete ? "text-emerald-700" : "text-amber-700")}
      >
        {statusText}
      </p>
    </section>
  );
}

/**
 * Bajar el cupo de staff por debajo de lo asignado: el operador elige exactamente lo que sobra
 * (asientos del croquis y/o camas de cada hotel afectado, con un tope independiente por bloque,
 * para no dejar al staff restante sin lugar) y el tour se guarda en un solo paso. Nunca se libera
 * un lugar que no eligió.
 */
export function ReleaseStaffSeatsDialog({
  isOpen,
  onClose,
  onConfirm,
  isSaving,
  allocations,
}: ReleaseStaffSeatsDialogProps) {
  const { requestedStaffCapacity, seats, hotels } = allocations;
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [selectedBeds, setSelectedBeds] = useState<Record<string, string[]>>({});

  const seatsRequired = seats?.requiredCount ?? 0;
  const seatOptions = sortLabels(seats?.releasableSeatLabels ?? []);
  // Si el croquis trae menos asientos liberables que los que sobran, no hay nada que elegir.
  const seatsBlocked = seats !== null && seatOptions.length < seatsRequired;

  const isAllSelected =
    (seats === null || selectedSeats.length === seatsRequired) &&
    hotels.every((hotel) => (selectedBeds[hotel.hotelId]?.length ?? 0) === hotel.requiredCount);
  const canSubmit = !seatsBlocked && isAllSelected && !isSaving;

  const hasHotels = hotels.length > 0;
  const title =
    seats && hasHotels
      ? "Libera lugares de staff"
      : hasHotels
        ? "Libera camas de staff"
        : "Libera asientos de staff";

  const description = (() => {
    if (seatsBlocked) {
      return `Quieres bajar el cupo de staff a ${requestedStaffCapacity}, pero hay asientos de staff fijos en el croquis del vehículo que no se pueden liberar.`;
    }
    if (seats && !hasHotels) {
      return `Tienes ${countText(seats.assignedCount, "asiento asignado", "asientos asignados")} al staff en el croquis del vehículo y quieres bajar el cupo a ${requestedStaffCapacity}. Elige ${seatsRequired === 1 ? "1 asiento para liberarlo" : `${seatsRequired} asientos para liberarlos`} aquí mismo y guardar los cambios.`;
    }
    if (!seats && hotels.length === 1) {
      const [hotel] = hotels;
      return `Tienes ${countText(hotel.assignedCount, "cama asignada", "camas asignadas")} al staff en ${hotel.hotelName} y quieres bajar el cupo a ${requestedStaffCapacity}. Elige ${hotel.requiredCount === 1 ? "1 cama para liberarla" : `${hotel.requiredCount} camas para liberarlas`} aquí mismo y guardar los cambios.`;
    }
    return `Quieres bajar el cupo de staff a ${requestedStaffCapacity}, pero hay lugares asignados que superan ese límite. Elige los lugares que quieres liberar para guardar los cambios.`;
  })();

  const handleConfirm = (): void => {
    onConfirm({
      seatLabels: sortLabels(selectedSeats),
      lodgingSlots: hotels.flatMap((hotel) =>
        (selectedBeds[hotel.hotelId] ?? []).flatMap((key) => {
          const bed = hotel.beds.find((item) => `${item.roomId}:${item.slotIndex}` === key);
          return bed ? [{ roomId: bed.roomId, slotIndex: bed.slotIndex }] : [];
        }),
      ),
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="max-h-[85vh] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:max-w-[500px]">
        <DialogHeader className="gap-1.5 text-left">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <DialogTitle className="text-lg font-bold tracking-tight text-slate-900">
              {title}
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm leading-relaxed text-slate-600">
            {description}
          </DialogDescription>
        </DialogHeader>

        {seatsBlocked && seats ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
            {seatOptions.length === 0
              ? "Los asientos de staff de este vehículo vienen fijos en su croquis y no se pueden liberar."
              : `Solo ${countText(seatOptions.length, "asiento de staff se puede", "asientos de staff se pueden")} liberar; los demás vienen fijos en el croquis del vehículo.`}{" "}
            Aumenta los lugares de staff a {seats.assignedCount - seatOptions.length} o más para
            guardar.
          </div>
        ) : (
          <div className="space-y-5">
            {seats && (
              <SelectionGroup
                idPrefix="release-staff-seat"
                layout="chips"
                title={`Croquis del vehículo · Elige ${countText(seatsRequired, "asiento", "asientos")}`}
                note="Los asientos que liberes quedarán disponibles para pasajeros."
                options={seatOptions.map((label) => ({
                  key: label,
                  label,
                  ariaLabel: `Asiento ${label}`,
                }))}
                required={seatsRequired}
                selected={selectedSeats}
                onChange={setSelectedSeats}
                isSaving={isSaving}
                statusText={getStatusText(
                  selectedSeats.length,
                  seatsRequired,
                  ["asiento", "asientos"],
                  seatsRequired === 1
                    ? `Se liberará el asiento ${sortLabels(selectedSeats)[0]}.`
                    : `Se liberarán ${seatsRequired} asientos: ${sortLabels(selectedSeats).join(", ")}.`,
                )}
              />
            )}
            {hotels.map((hotel) => {
              const selected = selectedBeds[hotel.hotelId] ?? [];
              const beds = [...hotel.beds].sort(
                (a, b) => naturalCompare(a.roomLabel, b.roomLabel) || a.slotIndex - b.slotIndex,
              );
              return (
                <SelectionGroup
                  key={hotel.hotelId}
                  idPrefix={`release-staff-bed-${hotel.hotelId}`}
                  layout="list"
                  title={`${hotel.hotelName} · Elige ${countText(hotel.requiredCount, "cama", "camas")}`}
                  options={beds.map((bed) => ({
                    key: `${bed.roomId}:${bed.slotIndex}`,
                    label: `${bed.roomLabel} · ${bed.bedLabel}`,
                    ariaLabel: `${hotel.hotelName}: ${bed.roomLabel} · ${bed.bedLabel}`,
                  }))}
                  required={hotel.requiredCount}
                  selected={selected}
                  onChange={(next) =>
                    setSelectedBeds((current) => ({ ...current, [hotel.hotelId]: next }))
                  }
                  isSaving={isSaving}
                  statusText={getStatusText(
                    selected.length,
                    hotel.requiredCount,
                    ["cama", "camas"],
                    hotel.requiredCount === 1
                      ? `Se liberará 1 cama en ${hotel.hotelName}.`
                      : `Se liberarán ${hotel.requiredCount} camas en ${hotel.hotelName}.`,
                  )}
                />
              );
            })}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
            className="h-11 w-full rounded-xl px-4 sm:w-auto"
          >
            {seatsBlocked ? "Volver al formulario" : "Cancelar"}
          </Button>
          {!seatsBlocked && (
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!canSubmit}
              className="h-11 w-full rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700 sm:w-auto"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              Liberar y guardar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
