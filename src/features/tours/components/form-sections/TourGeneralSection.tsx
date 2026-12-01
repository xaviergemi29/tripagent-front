"use client";

import { useFormContext, useWatch, Controller } from "react-hook-form";
import { MapPin, AlertCircle, Bus, Info, Users } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/shared/NumericInput";
import { Textarea } from "@/components/ui/textarea";
import { TOUR_FORM_COPY } from "@/features/tours/constants/copy";
import { TourInput } from "@/features/tours/schemas/tour.schema";
import { TOUR_MODALITY } from "@/shared/constants/domain.constants";
import { TourTransportModalityField } from "./TourTransportModalityField";

interface TourGeneralSectionProps {
  /** Hoy (CDMX) o, al editar, la fecha guardada si ya pasó. */
  minDepartureDate?: string;
  /** Unidad asignada al editar: tope de la capacidad total (candado tour ↔ vehículo). */
  vehicle?: { name: string; passengerSeats: number } | null;
  /** Aplica el cambio de modalidad con respaldo de staff y paradas (lo resuelve `TourForm`). */
  onModalityChange?: (next: TourInput["transportModality"]) => void;
  /** Hay staff o paradas respaldados en memoria (se recuperan al volver a "con transporte"). */
  hasStashedData?: boolean;
}

export function TourGeneralSection({
  minDepartureDate,
  vehicle,
  onModalityChange,
  hasStashedData = false,
}: TourGeneralSectionProps = {}) {
  const { control, setValue } = useFormContext<TourInput>();
  const [maxCapacity, staffCapacity, transportModality, departureDate] = useWatch({
    control,
    name: ["maxCapacity", "staffCapacity", "transportModality", "departureDateTime"],
  });
  const isIndependent = transportModality === TOUR_MODALITY.INDEPENDENT_ACCESS;
  // Vista previa de lo capturado; la API recalcula y valida la capacidad vendible.
  const sellableSeats = isIndependent
    ? Math.max(0, Number(maxCapacity) || 0)
    : Math.max(0, (Number(maxCapacity) || 0) - (Number(staffCapacity) || 0));
  const isStaffOverCapacity =
    !isIndependent && Number(maxCapacity) > 0 && Number(staffCapacity) >= Number(maxCapacity);
  const sellableTone = isStaffOverCapacity
    ? "border-red-200 bg-red-50 text-red-700"
    : sellableSeats >= 1
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-slate-200 bg-white text-slate-600";
  const sellableSummary = (
    <p
      aria-live="polite"
      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium ${sellableTone}`}
    >
      <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        Lugares disponibles para venta al público:{" "}
        <span className="font-bold">{sellableSeats}</span>
      </span>
    </p>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-indigo-600">
        <MapPin className="h-5 w-5" />
        <h3 className="text-lg font-semibold">1. Datos de la Excursión</h3>
      </div>

      <TourTransportModalityField
        onModalityChange={(next) =>
          onModalityChange ? onModalityChange(next) : setValue("transportModality", next)
        }
        vehicle={vehicle}
      />
      {isIndependent && !vehicle && (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
          <span>
            Sin vehículo ni asientos asignados. Todos los lugares del cupo salen a la venta.
            {hasStashedData &&
              " Si regresas a «Tour con Transporte», recuperamos lo que habías capturado."}
          </span>
        </p>
      )}

      <Controller
        name="title"
        control={control}
        render={({ field, fieldState }) => (
          <div className="space-y-1.5">
            <Label htmlFor="tour-title" className="font-semibold text-slate-700">
              Nombre del Tour <span className="text-red-500">*</span>
            </Label>
            <Input
              {...field}
              id="tour-title"
              placeholder={
                isIndependent
                  ? "Ej. Ascenso al Cofre de Perote"
                  : "Ej. Expedición Huasteca Potosina 3 Días"
              }
              className={`h-11 bg-slate-50/50 text-base sm:h-10 sm:text-sm ${fieldState.error ? "border-red-500 focus-visible:ring-red-400" : ""}`}
            />
            {fieldState.error && (
              <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {fieldState.error.message}
              </p>
            )}
          </div>
        )}
      />

      <Controller
        name="description"
        control={control}
        render={({ field, fieldState }) => (
          <div className="space-y-1.5">
            <Label htmlFor="tour-description" className="font-semibold text-slate-700">
              {TOUR_FORM_COPY.fields.description}{" "}
              <span className="font-normal text-slate-400">(opcional)</span>
            </Label>
            <Textarea
              {...field}
              id="tour-description"
              value={field.value ?? ""}
              rows={4}
              placeholder={
                isIndependent
                  ? "Ej. Ruta guiada de senderismo, incluye guías certificados, seguro de actividad y box lunch."
                  : "Ej. Viaje redondo con visita guiada a las cascadas, comida típica incluida y tiempo libre en el pueblo."
              }
              className="bg-slate-50/50 text-base sm:text-sm"
            />
            {fieldState.error && (
              <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {fieldState.error.message}
              </p>
            )}
          </div>
        )}
      />

      <Controller
        name="destinationType"
        control={control}
        render={({ field }) => (
          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700">Tipo de destino</Label>
            <div role="radiogroup" className="grid grid-cols-2 gap-3">
              {(
                [
                  { value: "NATIONAL", label: "Nacional" },
                  { value: "INTERNATIONAL", label: "Internacional" },
                ] as const
              ).map((option) => {
                const isSelected = (field.value ?? "NATIONAL") === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => field.onChange(option.value)}
                    className={`h-11 rounded-xl border text-base font-semibold transition-colors sm:h-10 sm:text-sm ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/40 text-indigo-700 ring-1 ring-indigo-600/20"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Se usa en el historial de viajeros para distinguir viajes nacionales e
              internacionales.
            </p>
          </div>
        )}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Controller
          name="departureDateTime"
          control={control}
          render={({ field, fieldState }) => (
            <div className="space-y-1.5">
              <Label htmlFor="tour-departure" className="text-xs font-bold text-slate-700">
                Fecha de Salida <span className="text-red-500">*</span>
              </Label>
              <Input
                {...field}
                id="tour-departure"
                type="date"
                min={minDepartureDate}
                className={`h-11 rounded-xl bg-slate-50/50 text-base sm:text-sm ${fieldState.error ? "border-red-500" : "border-slate-200"}`}
              />
              {fieldState.error && (
                <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {fieldState.error.message}
                </p>
              )}
            </div>
          )}
        />

        <Controller
          name="returnDate"
          control={control}
          render={({ field, fieldState }) => (
            <div className="space-y-1.5">
              <Label htmlFor="tour-return" className="text-xs font-bold text-slate-700">
                Fecha de Regreso (Fin de Tour)
              </Label>
              <Input
                {...field}
                id="tour-return"
                type="date"
                min={departureDate || undefined}
                className={`h-11 rounded-xl bg-slate-50/50 text-base sm:text-sm ${fieldState.error ? "border-red-500" : "border-slate-200"}`}
                value={field.value ?? ""}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Déjalo vacío si es viaje de 1 día (ida y vuelta). Necesario si incluye noches de
                hospedaje.
              </p>
              {fieldState.error && (
                <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {fieldState.error.message}
                </p>
              )}
            </div>
          )}
        />
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
          <Controller
            name="maxCapacity"
            control={control}
            render={({ field, fieldState }) => (
              <div className="space-y-1.5">
                <Label htmlFor="tour-capacity" className="text-xs font-bold text-slate-700">
                  {isIndependent ? "Cupo máximo de participantes" : "Capacidad total de la unidad"}{" "}
                  <span className="text-red-500">*</span>
                </Label>
                <NumericInput
                  id="tour-capacity"
                  name={field.name}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  inputMode="numeric"
                  min={1}
                  placeholder="Ej. 20"
                  value={field.value}
                  onValueChange={field.onChange}
                  className={`h-11 rounded-xl bg-white text-base sm:h-10 sm:text-sm ${fieldState.error ? "border-red-500" : "border-slate-200"}`}
                />
                {fieldState.error && (
                  <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {fieldState.error.message}
                  </p>
                )}
              </div>
            )}
          />

          {!isIndependent && (
            <Controller
              name="staffCapacity"
              control={control}
              render={({ field, fieldState }) => (
                <div className="space-y-1.5">
                  <Label htmlFor="tour-staff-capacity" className="text-xs font-bold text-slate-700">
                    Lugares bloqueados para staff
                  </Label>
                  <NumericInput
                    id="tour-staff-capacity"
                    name={field.name}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    inputMode="numeric"
                    min={0}
                    placeholder="Ej. 1 (guía)"
                    value={field.value}
                    onValueChange={field.onChange}
                    className={`h-11 rounded-xl bg-white text-base sm:h-10 sm:text-sm ${fieldState.error ? "border-red-500" : "border-slate-200"}`}
                  />
                  {fieldState.error && (
                    <p className="animate-in fade-in flex items-center gap-1 text-xs font-medium text-red-500">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {fieldState.error.message}
                    </p>
                  )}
                </div>
              )}
            />
          )}
          {isIndependent && sellableSummary}
        </div>

        {vehicle && (
          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3 text-xs text-indigo-950 sm:text-sm">
            <Bus className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <p>
              Unidad asignada: {vehicle.name} ({vehicle.passengerSeats} asientos). La capacidad
              total del tour no puede superar este límite.
            </p>
          </div>
        )}

        {!isIndependent && sellableSummary}
      </div>
    </div>
  );
}
