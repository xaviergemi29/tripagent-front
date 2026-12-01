"use client";

import { useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form";
import { Plus, Trash2, MapPin, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { TOUR_MODALITY } from "@/shared/constants/domain.constants";
import { TourInput } from "../../schemas/tour.schema";

const INPUT_BASE = "h-11 w-full min-w-0 bg-white text-base sm:text-sm";

export function TourBoardingSection() {
  // `useWatch` y `useFormState` (no `watch` ni `formState` del contexto): con el React Compiler,
  // `watch()` quedaba memorizado y al elegir "Hiking" la sección no cambiaba (2026-11-15).
  const { control, register } = useFormContext<TourInput>();
  const { errors } = useFormState({ control });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "boardingPoints",
  });

  const transportModality = useWatch({ control, name: "transportModality" });
  const isHiking = transportModality === TOUR_MODALITY.INDEPENDENT_ACCESS;
  const showStopHeader = fields.length > 1;

  return (
    <div className="space-y-6">
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2 text-indigo-600">
            <MapPin className="h-5 w-5" />
            <h3 className="text-lg font-semibold">
              {isHiking ? "2. Punto de Encuentro" : "2. Puntos de Abordaje"}
            </h3>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ location: "", time: "07:00" })}
            className="h-9 border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800"
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Añadir Parada
          </Button>
        </div>

        <div className="space-y-3">
          {fields.map((field, index) => {
            const locationError = errors.boardingPoints?.[index]?.location;
            const timeError = errors.boardingPoints?.[index]?.time;

            return (
              // field.id es un hash que genera react-hook-form para React, NO es de la base de datos.
              <div
                key={field.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all"
              >
                {showStopHeader && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Parada {index + 1}</span>
                    <Button
                      aria-label={`Quitar parada ${index + 1}`}
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => remove(index)}
                      className="h-9 w-9 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="w-full min-w-0 space-y-1.5 sm:flex-1">
                    <Label
                      htmlFor={`tour-boarding-${index}-location`}
                      className="text-xs font-bold tracking-wider text-slate-500 uppercase"
                    >
                      {isHiking && index === 0
                        ? "Lugar de encuentro / Inicio de ruta"
                        : "Punto o referencia de parada"}{" "}
                      <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id={`tour-boarding-${index}-location`}
                      {...register(`boardingPoints.${index}.location`)}
                      placeholder={
                        isHiking && index === 0
                          ? "Ej. Caseta Parque Nacional Cofre de Perote"
                          : index === 0
                            ? "Ej. Oxxo Tec, Veracruz"
                            : "Ej. Plaza Cristal, Xalapa"
                      }
                      className={`${INPUT_BASE} ${locationError ? "border-red-500 focus-visible:ring-red-400" : ""}`}
                    />
                    {locationError && (
                      <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {locationError.message}
                      </p>
                    )}
                  </div>

                  <div className="w-full min-w-0 space-y-1.5 sm:w-36">
                    <Label
                      htmlFor={`tour-boarding-${index}-time`}
                      className="text-xs font-bold tracking-wider text-slate-500 uppercase"
                    >
                      {isHiking && index === 0 ? "Hora de cita" : "Hora de salida"}{" "}
                      <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id={`tour-boarding-${index}-time`}
                      type="time"
                      {...register(`boardingPoints.${index}.time`)}
                      className={`${INPUT_BASE} ${timeError ? "border-red-500 focus-visible:ring-red-400" : ""}`}
                    />
                    {timeError && (
                      <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {timeError.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {isHiking && (
          <p className="text-xs text-slate-500">
            Estos puntos y horarios aparecerán en el folleto público y en el pase de tus
            participantes.
          </p>
        )}
      </div>
    </div>
  );
}
