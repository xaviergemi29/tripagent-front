"use client";

import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { AlertTriangle, CheckCircle2, ChevronDown, Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneField } from "@/components/shared/PhoneField";
import { BirthDateSelect } from "@/features/external-registration/components/BirthDateSelect";
import { formatPhoneForDisplay, toE164 } from "@/shared/utils/phone.util";
import { formatBirthdateAndAge } from "@/shared/utils/tour-date.util";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import { cn } from "@/lib/utils";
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
  lookup: TitularLookupState;
  isLookingUp: boolean;
  isDisabled: boolean;
  onSearch: () => void;
  onResetTitular: () => void;
}

export function EnrollmentTitularStep({
  lookup,
  isLookingUp,
  isDisabled,
  onSearch,
  onResetTitular,
}: EnrollmentTitularStepProps) {
  const {
    register,
    setValue,
    trigger,
    control,
    formState: { errors },
  } = useFormContext<DirectEnrollmentFormInput>();
  const titular = useWatch({ control, name: "titular" });
  const [showEmergency, setShowEmergency] = useState(false);
  const titularErrors = errors.titular;
  const isFound = lookup.status === "found";
  const birth = isFound ? formatBirthdateAndAge(titular.birthDate) : null;
  const emergencyOpen = showEmergency || Boolean(titular.emergencyContactName);

  return (
    <div className="space-y-5">
      <EnrollmentField
        id="de-titular-whatsapp"
        label="WhatsApp del titular *"
        error={titularErrors?.whatsapp?.message}
        hint="Si ya viajó con tu agencia, lo encontramos y llenamos sus datos."
      >
        <div className="flex gap-2">
          <div className="w-full min-w-0 flex-1">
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
              className="h-11 shrink-0 border-indigo-200 text-indigo-700"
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

      {isFound && (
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
                  ? "Esta persona ya está inscrita en este tour"
                  : "Viajero encontrado"}
              </p>
              <dl className="space-y-0.5 text-xs text-slate-600">
                <div className="truncate text-sm font-medium text-slate-800">
                  {titular.fullName}
                </div>
                <div>
                  {formatPhoneForDisplay(toE164(titular.whatsapp, titular.whatsappCountry))}
                </div>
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
              {titular.isEnrolled && (
                <p className="pt-1 text-xs font-medium text-red-700">
                  Ya cuenta con un lugar en este tour. Usa otro número para continuar.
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

      {!lookup.locked.emergency && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <button
            type="button"
            onClick={() => setShowEmergency((open) => !open)}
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
