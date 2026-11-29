"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, ShieldOff } from "lucide-react";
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

interface ReleaseStaffSeatsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Reenvía el PATCH con `releaseStaffSeats` = las etiquetas elegidas. */
  onConfirm: (seatLabels: string[]) => void;
  isSaving: boolean;
  /** Mensaje del 409 `STAFF_SEATS_EXCEED_CAPACITY` (lo redacta la API). */
  message: string;
  assignedStaffSeats: number;
  requestedStaffCapacity: number;
  /** Bloqueos de staff liberables (los asientos de staff del croquis no se liberan). */
  releasableSeatLabels: string[];
}

const plural = (count: number, singular: string, pluralForm: string): string =>
  `${count} ${count === 1 ? singular : pluralForm}`;

/**
 * Bajar el cupo de staff por debajo de los asientos de staff asignados: el operador elige
 * exactamente qué bloqueos liberar (al menos los que sobran) y el tour se guarda en un solo paso.
 * Nunca se libera un asiento que no eligió.
 */
export function ReleaseStaffSeatsDialog({
  isOpen,
  onClose,
  onConfirm,
  isSaving,
  message,
  assignedStaffSeats,
  requestedStaffCapacity,
  releasableSeatLabels,
}: ReleaseStaffSeatsDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const required = Math.max(0, assignedStaffSeats - requestedStaffCapacity);
  const canRelease = releasableSeatLabels.length >= required;
  const missing = Math.max(0, required - selected.length);

  const toggle = (label: string): void =>
    setSelected((current) =>
      current.includes(label) ? current.filter((item) => item !== label) : [...current, label],
    );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <DialogHeader className="text-left">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-8 ring-amber-50/50">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-lg font-bold tracking-tight text-slate-900">
            Libera asientos de staff para reducir el cupo
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-slate-600">
            {message}
          </DialogDescription>
        </DialogHeader>

        {canRelease ? (
          <div className="mt-1 space-y-3">
            <p className="text-sm text-slate-700">
              Elige {required === 1 ? "el asiento" : `al menos ${required} asientos`} que quieres
              liberar. Quedarán <strong>disponibles para pasajeros</strong> en el croquis.
            </p>
            <ul
              aria-label="Asientos de staff liberables"
              className="grid grid-cols-3 gap-2 sm:grid-cols-4"
            >
              {releasableSeatLabels.map((label) => {
                const isChecked = selected.includes(label);
                const id = `release-staff-seat-${label}`;
                return (
                  <li key={label}>
                    <label
                      htmlFor={id}
                      className={cn(
                        "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors",
                        isChecked
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                      )}
                    >
                      <Checkbox
                        id={id}
                        checked={isChecked}
                        onCheckedChange={() => toggle(label)}
                        aria-label={`Asiento ${label}`}
                        disabled={isSaving}
                      />
                      {label}
                    </label>
                  </li>
                );
              })}
            </ul>
            <p
              role="status"
              className={cn(
                "text-xs font-medium",
                missing > 0 ? "text-amber-700" : "text-emerald-700",
              )}
            >
              {missing > 0
                ? `Elige ${plural(missing, "asiento más", "asientos más")} para poder guardar.`
                : `Se liberarán ${plural(selected.length, "asiento", "asientos")}: ${selected.join(", ")}.`}
            </p>
          </div>
        ) : (
          <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
            {releasableSeatLabels.length === 0
              ? "Los asientos de staff de este vehículo vienen fijos en su croquis y no se pueden liberar."
              : `Solo ${plural(releasableSeatLabels.length, "asiento de staff se puede", "asientos de staff se pueden")} liberar; los demás vienen fijos en el croquis del vehículo.`}{" "}
            Aumenta los lugares de staff a {assignedStaffSeats - releasableSeatLabels.length} o más
            para guardar.
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
            className="h-11 rounded-xl px-4"
          >
            {canRelease ? "Cancelar" : "Volver al formulario"}
          </Button>
          {canRelease && (
            <Button
              type="button"
              onClick={() => onConfirm(selected)}
              disabled={isSaving || missing > 0}
              className="h-11 rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldOff className="h-4 w-4" aria-hidden="true" />
              )}
              Liberar y guardar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
