"use client";

import { useState } from "react";
import { Controller, useFormContext, useFormState, useWatch } from "react-hook-form";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PhoneField } from "@/components/shared/PhoneField";
import { BirthDateSelect } from "@/features/external-registration/components/BirthDateSelect";
import { formatPhoneForDisplay, toE164 } from "@/shared/utils/phone.util";
import { formatBirthdateAndAge } from "@/shared/utils/tour-date.util";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import { cn } from "@/lib/utils";
import { EnrollmentBoardingSelect, type EnrollmentBoardingPoint } from "./EnrollmentBoardingSelect";
import { EmergencyContactFields } from "./EnrollmentContactFields";
import { ENROLLMENT_INPUT_CLASS, EnrollmentField } from "./EnrollmentField";

/** Qué datos del viajero encontrado ya estaban guardados (esos no se editan: la API no los pisa). */
export interface TitularLockedFields {
  fullName: boolean;
  birthDate: boolean;
  email: boolean;
  emergency: boolean;
}

export interface TitularLookupState {
  status: "idle" | "found" | "new";
  locked: TitularLockedFields;
}

export const INITIAL_TITULAR_LOOKUP: TitularLookupState = {
  status: "idle",
  locked: { fullName: false, birthDate: false, email: false, emergency: false },
};

interface EnrollmentTitularStepProps {
  /** Puntos de abordaje del tour; vacío = el tour no los usa. */
  boardingPoints: EnrollmentBoardingPoint[];
  lookup: TitularLookupState;
  isLookingUp: boolean;
  isDisabled: boolean;
  onSearch: () => void;
  onResetTitular: () => void;
}

export function EnrollmentTitularStep({
  boardingPoints,
  lookup,
  isLookingUp,
  isDisabled,
  onSearch,
  onResetTitular,
}: EnrollmentTitularStepProps) {
  const { register, setValue, trigger, control } = useFormContext<DirectEnrollmentFormInput>();
  // Errores con suscripción propia: el `formState` del contexto no siempre se actualiza.
  const { errors } = useFormState({ control, name: "titular" });
  const titular = useWatch({ control, name: "titular" });
  // `null` = automático (abierto si ya tiene texto); al tocar el encabezado manda la persona.
  const [emergencyToggle, setEmergencyToggle] = useState<boolean | null>(null);
  const titularErrors = errors.titular;
  const isFound = lookup.status === "found";
  const birth = isFound ? formatBirthdateAndAge(titular.birthDate) : null;
  const emergencyOpen = emergencyToggle ?? Boolean(titular.emergencyContactName);
  const hasMissingFields = Object.values(lookup.locked).some((locked) => !locked);
  const whatsappDisplay = formatPhoneForDisplay(
    toE164(titular.whatsapp, titular.whatsappCountry) ?? titular.whatsapp,
  );

  return (
    <div className="space-y-5">
      <EnrollmentField
        id="de-titular-whatsapp"
        label="WhatsApp del titular *"
        error={titularErrors?.whatsapp?.message}
        hint="Si ya viajó con tu agencia, lo encontramos y llenamos sus datos."
      >
        <div className="flex flex-col gap-2 min-[400px]:flex-row">
          {/* Enter busca al viajero; no envía el formulario. */}
          <div
            className="w-full min-w-0 flex-1"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSearch();
              }
            }}
          >
            <PhoneField
              id="de-titular-whatsapp"
              registration={register("titular.whatsapp")}
              country={titular.whatsappCountry}
              onCountryChange={(next) => {
                setValue("titular.whatsappCountry", next, { shouldDirty: true });
                void trigger("titular.whatsapp");
              }}
              onBlur={onSearch}
              placeholder="2281234567"
              autoComplete="tel-national"
              aria-label="WhatsApp del titular"
              invalid={Boolean(titularErrors?.whatsapp)}
              disabled={isDisabled || isFound}
              inputClassName="h-11 text-base sm:text-sm"
            />
          </div>
          {!isFound && (
            <Button
              type="button"
              variant="outline"
              onClick={onSearch}
              disabled={isDisabled || isLookingUp}
              className="h-11 w-full shrink-0 border-indigo-200 text-indigo-700 min-[400px]:w-auto"
            >
              {isLookingUp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span className="ml-2">Buscar</span>
            </Button>
          )}
        </div>
      </EnrollmentField>

      {isLookingUp && (
        <div
          role="status"
          aria-label="Buscando viajero"
          className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-4"
        >
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3.5 w-48" />
        </div>
      )}

      {!isLookingUp && lookup.status === "new" && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-indigo-800 sm:text-sm"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          Viajero nuevo en tu agencia. Completa sus datos para registrarlo.
        </p>
      )}

      {!isLookingUp && isFound && (
        <div
          role="status"
          className={`rounded-xl border p-4 ${
            titular.isEnrolled ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"
          }`}
        >
          <div className="flex items-start gap-3">
            {titular.isEnrolled ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-bold text-slate-900">
                {titular.isEnrolled
                  ? "Esta persona ya tiene lugar en este tour"
                  : "Viajero encontrado"}
              </p>
              <dl className="space-y-0.5 text-xs text-slate-600">
                <div className="truncate text-sm font-medium text-slate-800">
                  {titular.fullName}
                </div>
                <div>{whatsappDisplay}</div>
                {birth && (
                  <div>
                    Nació el {birth.formattedDate}
                    {birth.age !== null && ` · ${birth.age} años`}
                  </div>
                )}
                {lookup.locked.email && <div className="truncate">{titular.email}</div>}
                {lookup.locked.emergency && (
                  <div className="truncate">
                    Emergencia: {titular.emergencyContactName} ·{" "}
                    {formatPhoneForDisplay(
                      toE164(titular.emergencyContactPhone, titular.emergencyContactCountry),
                    )}
                  </div>
                )}
              </dl>
              {!titular.isEnrolled && (
                <p className="pt-1 text-xs text-emerald-800">
                  {hasMissingFields
                    ? "Ya tenemos datos guardados. Completa únicamente los campos que faltan abajo."
                    : "Sus datos ya están completos en tu directorio. Revisa y continúa."}
                </p>
              )}
              {titular.isEnrolled && (
                <p className="pt-1 text-xs font-medium text-red-700">
                  Este WhatsApp ya está registrado en una reserva activa de este tour. Cambia el
                  número si deseas inscribir a otro titular.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onResetTitular}
              disabled={isDisabled}
              className="shrink-0 text-xs font-semibold text-indigo-600 hover:underline"
            >
              Cambiar número
            </button>
          </div>
        </div>
      )}

      {!lookup.locked.fullName && (
        <EnrollmentField
          id="de-titular-name"
          label="Nombre completo *"
          error={titularErrors?.fullName?.message}
        >
          <Input
            id="de-titular-name"
            {...register("titular.fullName")}
            placeholder="Ej. Carlos Pérez"
            autoComplete="off"
            disabled={isDisabled}
            className={ENROLLMENT_INPUT_CLASS}
          />
        </EnrollmentField>
      )}
      {!lookup.locked.birthDate && (
        <EnrollmentField
          id="de-titular-birth"
          label="Fecha de nacimiento *"
          error={titularErrors?.birthDate?.message}
          hint="El titular debe tener 18 años o más."
        >
          <Controller
            control={control}
            name="titular.birthDate"
            render={({ field }) => (
              <BirthDateSelect
                id="de-titular-birth"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={Boolean(titularErrors?.birthDate)}
                disabled={isDisabled}
              />
            )}
          />
        </EnrollmentField>
      )}
      {!lookup.locked.email && (
        <EnrollmentField
          id="de-titular-email"
          label="Correo electrónico (opcional)"
          error={titularErrors?.email?.message}
        >
          <Input
            id="de-titular-email"
            {...register("titular.email")}
            type="email"
            placeholder="correo@ejemplo.com"
            autoComplete="off"
            disabled={isDisabled}
            className={ENROLLMENT_INPUT_CLASS}
          />
        </EnrollmentField>
      )}

      {boardingPoints.length > 0 && (
        <EnrollmentField
          id="de-titular-boarding"
          label="Punto de abordaje del titular *"
          error={titularErrors?.boardingPoint?.message}
        >
          <EnrollmentBoardingSelect
            id="de-titular-boarding"
            points={boardingPoints}
            disabled={isDisabled}
            invalid={Boolean(titularErrors?.boardingPoint)}
            {...register("titular.boardingPoint")}
          />
        </EnrollmentField>
      )}

      {!lookup.locked.emergency && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <button
            type="button"
            onClick={() => setEmergencyToggle(!emergencyOpen)}
            aria-expanded={emergencyOpen}
            className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-800"
          >
            Contacto de emergencia (opcional)
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 transition-transform", emergencyOpen && "rotate-180")}
            />
          </button>
          {emergencyOpen && (
            <EmergencyContactFields
              basePath="titular"
              idPrefix="de-titular"
              disabled={isDisabled}
            />
          )}
        </div>
      )}
    </div>
  );
}
