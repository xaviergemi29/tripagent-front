"use client";

import { Controller, useFormContext } from "react-hook-form";
import { Bus, Info, Mountain, type LucideIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { TOUR_MODALITY } from "@/shared/constants/domain.constants";
import type { TourInput } from "../../schemas/tour.schema";

const OPTIONS: ReadonlyArray<{
  value: (typeof TOUR_MODALITY)[keyof typeof TOUR_MODALITY];
  title: string;
  description: string;
  Icon: LucideIcon;
}> = [
  {
    value: TOUR_MODALITY.TRANSPORT_INCLUDED,
    title: "Tour con Transporte",
    description: "Incluye unidad y puntos de abordaje",
    Icon: Bus,
  },
  {
    value: TOUR_MODALITY.INDEPENDENT_ACCESS,
    title: "Hiking / Llegada independiente",
    description: "Cada participante llega al punto de encuentro",
    Icon: Mountain,
  },
];

interface TourTransportModalityFieldProps {
  /** Aplica el cambio (con respaldo de staff y paradas); lo resuelve `TourForm`. */
  onModalityChange: (next: TourInput["transportModality"]) => void;
  /** Unidad asignada al editar: la modalidad queda fija en "con transporte". */
  vehicle?: { name: string } | null;
}

/** Modalidad del tour (Paso 1 del formulario): con transporte o llegada independiente. */
export function TourTransportModalityField({
  onModalityChange,
  vehicle,
}: TourTransportModalityFieldProps) {
  const { control } = useFormContext<TourInput>();
  const isLocked = !!vehicle;
  return (
    <Controller
      name="transportModality"
      control={control}
      render={({ field }) => (
        <div className="space-y-2">
          <Label id="tour-modality-label" className="font-semibold text-slate-700">
            Modalidad del tour
          </Label>
          <div
            role="radiogroup"
            aria-labelledby="tour-modality-label"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {OPTIONS.map(({ value, title, description, Icon }) => {
              const isSelected = (field.value ?? TOUR_MODALITY.TRANSPORT_INCLUDED) === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={isLocked}
                  onClick={() => onModalityChange(value)}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-50/40"
                      : "border-slate-200 bg-white enabled:hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isSelected ? "bg-indigo-100 text-indigo-600" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-slate-900">{title}</span>
                    <span className="text-xs text-slate-500">{description}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {vehicle && (
            <p className="flex items-start gap-1.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" aria-hidden="true" />
              Este tour ya tiene un vehículo asignado ({vehicle.name}). No se puede cambiar a
              Llegada independiente.
            </p>
          )}
        </div>
      )}
    />
  );
}
