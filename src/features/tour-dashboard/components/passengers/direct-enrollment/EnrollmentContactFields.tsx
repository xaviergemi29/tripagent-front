"use client";

import { useFormContext, useFormState, useWatch } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { PhoneField } from "@/components/shared/PhoneField";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import { ENROLLMENT_INPUT_CLASS, EnrollmentField } from "./EnrollmentField";

interface EmergencyFieldsProps {
  /** Ruta del titular (`titular`) o de un acompañante (`companions.0`). */
  basePath: "titular" | `companions.${number}`;
  idPrefix: string;
  disabled?: boolean;
}

/** Nombre y teléfono de emergencia (ambos o ninguno; la validación vive en el schema). */
export function EmergencyContactFields({ basePath, idPrefix, disabled }: EmergencyFieldsProps) {
  const { register, setValue, trigger, control } = useFormContext<DirectEnrollmentFormInput>();
  const { errors } = useFormState({ control, name: basePath });
  const country = useWatch({ control, name: `${basePath}.emergencyContactCountry` });
  const fieldErrors =
    basePath === "titular" ? errors.titular : errors.companions?.[Number(basePath.split(".")[1])];

  return (
    <div className="grid grid-cols-1 gap-3">
      <EnrollmentField
        id={`${idPrefix}-emergency-name`}
        label="Nombre del contacto"
        error={fieldErrors?.emergencyContactName?.message}
      >
        <Input
          id={`${idPrefix}-emergency-name`}
          {...register(`${basePath}.emergencyContactName`)}
          autoComplete="off"
          disabled={disabled}
          className={ENROLLMENT_INPUT_CLASS}
        />
      </EnrollmentField>
      <EnrollmentField
        id={`${idPrefix}-emergency-phone`}
        label="Teléfono del contacto"
        error={fieldErrors?.emergencyContactPhone?.message}
      >
        <PhoneField
          className="w-full min-w-0"
          id={`${idPrefix}-emergency-phone`}
          registration={register(`${basePath}.emergencyContactPhone`)}
          country={country}
          onCountryChange={(next) => {
            setValue(`${basePath}.emergencyContactCountry`, next, { shouldDirty: true });
            void trigger(`${basePath}.emergencyContactPhone`);
          }}
          autoComplete="off"
          aria-label="Teléfono del contacto de emergencia"
          invalid={Boolean(fieldErrors?.emergencyContactPhone)}
          disabled={disabled}
          inputClassName="h-11 text-base sm:text-sm"
        />
      </EnrollmentField>
    </div>
  );
}
