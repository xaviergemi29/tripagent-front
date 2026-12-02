"use client";

import { Controller, useFormContext, useFormState, useWatch } from "react-hook-form";
import { CheckCircle2, Plus, Trash2, User, UserPlus, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { PhoneField } from "@/components/shared/PhoneField";
import { BirthDateSelect } from "@/features/external-registration/components/BirthDateSelect";
import { PASSENGER_TYPE, type PassengerType } from "@/shared/constants/domain.constants";
import { cn } from "@/lib/utils";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import { EmergencyContactFields } from "./EnrollmentContactFields";
import { ENROLLMENT_INPUT_CLASS, EnrollmentField } from "./EnrollmentField";
import { EnrollmentBoardingSelect, type EnrollmentBoardingPoint } from "./EnrollmentBoardingSelect";

/** Estado de la búsqueda por WhatsApp de un acompañante (por id estable del campo). */
export type CompanionLookupStatus = "loading" | "found" | "new";

interface EnrollmentCompanionsStepProps {
  /** Puntos de abordaje del tour; vacío = el tour no los usa. */
  boardingPoints: EnrollmentBoardingPoint[];
  companionLookups: Record<string, CompanionLookupStatus | undefined>;
  /** Ids estables de `useFieldArray` (uno por acompañante). */
  companionKeys: string[];
  maxCompanions: number;
  isDisabled: boolean;
  onAddCompanion: () => void;
  onRemoveCompanion: (index: number) => void;
  onSetSolo: () => void;
  onLookupCompanion: (index: number) => void;
  onPassengerTypeChange: (index: number, type: PassengerType) => void;
}

const TYPE_OPTIONS: { value: PassengerType; label: string }[] = [
  { value: PASSENGER_TYPE.ADULT, label: "Adulto" },
  { value: PASSENGER_TYPE.CHILD, label: "Menor" },
];

export function EnrollmentCompanionsStep({
  boardingPoints,
  companionLookups,
  companionKeys,
  maxCompanions,
  isDisabled,
  onAddCompanion,
  onRemoveCompanion,
  onSetSolo,
  onLookupCompanion,
  onPassengerTypeChange,
}: EnrollmentCompanionsStepProps) {
  const isSearching = Object.values(companionLookups).includes("loading");
  const hasCompanions = companionKeys.length > 0;
  const canHaveCompanions = maxCompanions > 0;

  return (
    <div className="space-y-5">
      <div
        role="radiogroup"
        aria-label="¿Viaja solo o con acompañantes?"
        className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!hasCompanions}
          onClick={onSetSolo}
          disabled={isDisabled || isSearching}
          className={cn(
            "flex min-h-12 items-center justify-center gap-2 rounded-lg px-2.5 text-sm transition-all sm:text-base",
            !hasCompanions
              ? "bg-indigo-600 font-bold text-white shadow-xs"
              : "font-medium text-slate-600 hover:text-slate-900",
          )}
        >
          <User className="h-5 w-5 shrink-0" /> Viaja solo
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={hasCompanions}
          onClick={hasCompanions ? undefined : onAddCompanion}
          disabled={isDisabled || isSearching || !canHaveCompanions}
          className={cn(
            "flex min-h-12 items-center justify-center gap-2 rounded-lg px-2.5 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:text-base",
            hasCompanions
              ? "bg-indigo-600 font-bold text-white shadow-xs"
              : "font-medium text-slate-600 hover:text-slate-900",
          )}
        >
          <Users className="h-5 w-5 shrink-0" /> Lleva acompañantes
        </button>
      </div>

      {!canHaveCompanions && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 sm:text-sm"
        >
          Queda 1 lugar disponible en este tour. Puedes inscribir al titular, pero ya no hay lugares
          libres para acompañantes.
        </p>
      )}

      {companionKeys.map((key, index) => (
        <CompanionCard
          key={key}
          boardingPoints={boardingPoints}
          index={index}
          lookup={companionLookups[key]}
          isDisabled={isDisabled}
          onRemove={() => onRemoveCompanion(index)}
          onLookup={() => onLookupCompanion(index)}
          onTypeChange={(type) => onPassengerTypeChange(index, type)}
        />
      ))}

      {hasCompanions && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            onClick={onAddCompanion}
            disabled={isDisabled || isSearching || companionKeys.length >= maxCompanions}
            className="h-11 w-full border-dashed border-indigo-300 text-indigo-700"
          >
            <Plus className="mr-2 h-4 w-4" /> Agregar otro acompañante
          </Button>
          <p className="text-center text-xs text-slate-500">
            {companionKeys.length >= maxCompanions
              ? "Ya ocupaste todos los lugares disponibles para este grupo."
              : maxCompanions === 1
                ? "Puedes agregar 1 acompañante más con el último lugar disponible."
                : `Puedes agregar hasta ${maxCompanions} acompañantes más según los lugares libres.`}
          </p>
        </div>
      )}
    </div>
  );
}

interface CompanionCardProps {
  boardingPoints: EnrollmentBoardingPoint[];
  index: number;
  lookup: CompanionLookupStatus | undefined;
  isDisabled: boolean;
  onRemove: () => void;
  onLookup: () => void;
  onTypeChange: (type: PassengerType) => void;
}

function CompanionCard({
  boardingPoints,
  index,
  lookup,
  isDisabled,
  onRemove,
  onLookup,
  onTypeChange,
}: CompanionCardProps) {
  const { register, setValue, trigger, control } = useFormContext<DirectEnrollmentFormInput>();
  // Suscripción propia a los errores de esta tarjeta: el `formState` del contexto no se actualiza
  // cuando un error se borra (p. ej. al pasar a Menor).
  const { errors } = useFormState({ control, name: `companions.${index}` });
  const companion = useWatch({ control, name: `companions.${index}` });
  const companionErrors = errors.companions?.[index];
  const idPrefix = `de-companion-${index}`;
  // Mientras se busca al viajero se bloquea el resto del formulario (igual que en el titular).
  const busy = isDisabled || lookup === "loading";
  const isAdult = companion?.passengerType === PASSENGER_TYPE.ADULT;
  if (!companion) return null;

  return (
    <section
      aria-label={`Acompañante ${index + 1}`}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <UserPlus className="h-4 w-4 text-indigo-600" /> Acompañante {index + 1}
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Quitar acompañante ${index + 1}`}
          onClick={onRemove}
          disabled={busy}
          className="h-11 w-11 text-slate-500 hover:text-red-600 sm:h-9 sm:w-9"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div
        role="radiogroup"
        aria-label={`Tipo de viajero del acompañante ${index + 1}`}
        className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
      >
        {TYPE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={companion.passengerType === option.value}
            onClick={() => onTypeChange(option.value)}
            disabled={busy}
            className={cn(
              "min-h-11 rounded-md text-sm transition-all",
              companion.passengerType === option.value
                ? "bg-indigo-600 font-bold text-white shadow-xs"
                : "font-medium text-slate-600 hover:text-slate-900",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <EnrollmentField
        id={`${idPrefix}-whatsapp`}
        label={isAdult ? "WhatsApp *" : "WhatsApp (opcional)"}
        error={companionErrors?.whatsapp?.message}
      >
        <div
          className="w-full min-w-0"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onLookup();
            }
          }}
        >
          <PhoneField
            className="w-full min-w-0"
            id={`${idPrefix}-whatsapp`}
            registration={register(`companions.${index}.whatsapp`)}
            country={companion.whatsappCountry}
            onCountryChange={(next) => {
              setValue(`companions.${index}.whatsappCountry`, next, { shouldDirty: true });
              void trigger(`companions.${index}.whatsapp`);
            }}
            onBlur={onLookup}
            placeholder="2281234567"
            autoComplete="off"
            aria-label={`WhatsApp del acompañante ${index + 1}`}
            invalid={Boolean(companionErrors?.whatsapp)}
            disabled={busy}
            inputClassName="h-11 text-base sm:text-sm"
          />
        </div>
        {lookup === "loading" && (
          <div
            role="status"
            aria-label="Buscando viajero"
            className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-4"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3.5 w-48" />
          </div>
        )}
        {lookup === "found" && !companion.isEnrolled && (
          <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Encontrado en tu directorio.
          </p>
        )}
      </EnrollmentField>

      <EnrollmentField
        id={`${idPrefix}-name`}
        label="Nombre completo *"
        error={companionErrors?.fullName?.message}
      >
        <Input
          id={`${idPrefix}-name`}
          {...register(`companions.${index}.fullName`)}
          autoComplete="off"
          disabled={busy}
          className={ENROLLMENT_INPUT_CLASS}
        />
      </EnrollmentField>

      <EnrollmentField
        id={`${idPrefix}-birth`}
        label="Fecha de nacimiento *"
        error={companionErrors?.birthDate?.message}
        hint={isAdult ? "18 años o más." : "Menos de 18 años."}
      >
        <Controller
          control={control}
          name={`companions.${index}.birthDate`}
          render={({ field }) => (
            <BirthDateSelect
              id={`${idPrefix}-birth`}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              invalid={Boolean(companionErrors?.birthDate)}
              disabled={busy}
            />
          )}
        />
      </EnrollmentField>

      {isAdult && (
        <EnrollmentField
          id={`${idPrefix}-email`}
          label="Correo electrónico (opcional)"
          error={companionErrors?.email?.message}
        >
          <Input
            id={`${idPrefix}-email`}
            {...register(`companions.${index}.email`)}
            type="email"
            autoComplete="off"
            disabled={busy}
            className={ENROLLMENT_INPUT_CLASS}
          />
        </EnrollmentField>
      )}

      {boardingPoints.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <Controller
              control={control}
              name={`companions.${index}.inheritBoardingPoint`}
              render={({ field }) => (
                <Checkbox
                  id={`${idPrefix}-inherit-boarding`}
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                    if (checked === true) setValue(`companions.${index}.boardingPoint`, "");
                  }}
                  onBlur={field.onBlur}
                  disabled={busy}
                  className="mt-0.5"
                />
              )}
            />
            <Label
              htmlFor={`${idPrefix}-inherit-boarding`}
              className="text-sm leading-snug font-medium text-slate-700"
            >
              Sube en el mismo punto de abordaje que el titular
            </Label>
          </div>
          {!companion.inheritBoardingPoint && (
            <EnrollmentField
              id={`${idPrefix}-boarding`}
              label="Punto de abordaje del acompañante *"
              error={companionErrors?.boardingPoint?.message}
            >
              <EnrollmentBoardingSelect
                id={`${idPrefix}-boarding`}
                points={boardingPoints}
                disabled={busy}
                invalid={Boolean(companionErrors?.boardingPoint)}
                {...register(`companions.${index}.boardingPoint`)}
              />
            </EnrollmentField>
          )}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <Controller
            control={control}
            name={`companions.${index}.inheritEmergencyContact`}
            render={({ field }) => (
              <Checkbox
                id={`${idPrefix}-inherit-emergency`}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
                disabled={busy}
                className="mt-0.5"
              />
            )}
          />
          <Label
            htmlFor={`${idPrefix}-inherit-emergency`}
            className="text-sm leading-snug font-medium text-slate-700"
          >
            Usar el mismo contacto de emergencia del titular
          </Label>
        </div>
        {!companion.inheritEmergencyContact && (
          <EmergencyContactFields
            basePath={`companions.${index}`}
            idPrefix={idPrefix}
            disabled={busy}
          />
        )}
      </div>
    </section>
  );
}
