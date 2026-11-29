"use client";

import { useFormContext, useFieldArray, useWatch, Controller } from "react-hook-form";
import { getPassengerTypeAgeHint } from "@/shared/utils/tour-date.util";
import { Users, User, Plus, Trash2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { BookingInput } from "../schemas/booking.schema";
import { useEffect, useState } from "react";

import { PassengerTypeSwitch, type PassengerCategory } from "./PassengerTypeSwitch";
import { PickupPointSelector } from "./PickupPointSelector";
import { BirthDateSelect } from "./BirthDateSelect";
import { FormFieldError } from "./FormFieldError";
import { usePublicTravelerLookup } from "../hooks/usePublicTravelerLookup";
import { PASSENGER_TYPE } from "@/shared/constants/domain.constants";
import { PhoneField } from "@/components/shared/PhoneField";
import {
  DEFAULT_PHONE_COUNTRY,
  parseStoredPhone,
  toE164,
  type PhoneCountry,
} from "@/shared/utils/phone.util";

/** Campos del acompañante que copian al titular mientras su casilla está marcada. */
type CompanionSyncPath =
  | `companions.${number}.emergencyContactName`
  | `companions.${number}.emergencyContactCountry`
  | `companions.${number}.emergencyContactPhone`
  | `companions.${number}.boardingPoint`;

/** Acompañante encontrado por WhatsApp (`lookup-traveler`). */
interface FoundCompanion {
  hasEmail: boolean;
  hasBirthDate: boolean;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactCountry: PhoneCountry;
}

/** Atributo del bloque del paso visible: ahí se busca el primer error al avanzar o enviar. */
export const ACTIVE_STEP_ATTRIBUTE = "data-registration-step-active";

const INPUT_CLASS = "h-12 bg-white text-base";

interface CompanionsManagerProps {
  boardingPoints: { id: string; location: string; time: string }[];
  maxAllowedCompanions?: number;
  /** Token de la verificación del titular, para la búsqueda de acompañantes por WhatsApp. */
  holderAccessToken: string;
  onHolderSessionExpired: () => void;
  /** Paso 1 (titular): se muestra la pregunta "¿Cómo viajas esta vez?". */
  showGroupChoice: boolean;
  /** Acompañante del paso actual (uno por pantalla); `null` en los pasos sin acompañante. */
  activeCompanionIndex: number | null;
  /** Se agregó el acompañante `index` desde su paso: el formulario lleva a su pantalla. */
  onCompanionAdded: (index: number) => void;
  /** Se quitó el acompañante `index`: el formulario regresa a la pantalla anterior. */
  onCompanionRemoved: (index: number) => void;
}

/**
 * Acompañantes del registro del Magic Link. Todos quedan montados (conservan su estado y sus campos
 * registrados) y solo se muestra el del paso actual: una persona por pantalla.
 */
export function CompanionsManager({
  boardingPoints,
  maxAllowedCompanions,
  holderAccessToken,
  onHolderSessionExpired,
  showGroupChoice,
  activeCompanionIndex,
  onCompanionAdded,
  onCompanionRemoved,
}: CompanionsManagerProps) {
  const {
    control,
    register,
    setValue,
    getValues,
    trigger,
    getFieldState,
    formState: { errors },
  } = useFormContext<BookingInput>();

  const token = getValues("token");
  const { lookupTraveler } = usePublicTravelerLookup(token, {
    holderAccessToken,
    onHolderSessionExpired,
  });
  const hasCompanions = useWatch({ control, name: "hasCompanions" });
  const mainBoardingPoint = useWatch({ control, name: "mainClient.boardingPoint" });
  const mainEmergencyName = useWatch({ control, name: "mainClient.emergencyContactName" });
  const mainEmergencyPhone = useWatch({ control, name: "mainClient.emergencyContactPhone" });
  // Países iniciales del acompañante: los del titular (los grupos suelen compartir lada).
  const mainWhatsappCountry =
    useWatch({ control, name: "mainClient.whatsappCountry" }) ?? DEFAULT_PHONE_COUNTRY;
  const mainEmergencyCountry =
    useWatch({ control, name: "mainClient.emergencyContactCountry" }) ?? mainWhatsappCountry;

  const { fields, append, remove } = useFieldArray({ control, name: "companions" });
  const watchedCompanions = useWatch({ control, name: "companions" }) || [];

  // Estado por acompañante, indexado por `field.id` de useFieldArray (estable al eliminar uno).
  // - foundCompanions: encontrados por WhatsApp: qué campos llegaron con valor (solo esos se
  //   bloquean) y su propio contacto de emergencia, que se usa al desmarcar la casilla.
  // - ownDetails: atajo grupal DESMARCADO (punto de abordaje y contacto de emergencia propios).
  //   Sin entrada = marcado. Un acompañante recuperado del borrador con datos distintos a los del
  //   titular arranca desmarcado, así sus datos no se pisan con los del titular.
  const [foundCompanions, setFoundCompanions] = useState<Record<string, FoundCompanion>>({});
  const [ownDetails, setOwnDetails] = useState<Record<string, boolean>>(() => {
    const main = getValues("mainClient");
    const initial: Record<string, boolean> = {};
    fields.forEach((field, index) => {
      const companion = getValues(`companions.${index}`);
      const differs =
        (companion.boardingPoint ?? "") !== (main.boardingPoint ?? "") ||
        (companion.emergencyContactName ?? "") !== (main.emergencyContactName ?? "") ||
        (companion.emergencyContactPhone ?? "") !== (main.emergencyContactPhone ?? "");
      if (differs) initial[field.id] = true;
    });
    return initial;
  });

  // Con el atajo marcado, el acompañante sigue al titular: si el titular cambia su contacto de
  // emergencia o su punto de abordaje después de agregar acompañantes, se copian de nuevo.
  useEffect(() => {
    const sync = (path: CompanionSyncPath, value: string): boolean => {
      if (getValues(path) === value) return false;
      // Copiar un contacto todavía vacío del titular no debe pintar errores en el acompañante (el
      // viajero aún no llegó a ese campo): solo se valida con valor o si ya había un error.
      setValue(path, value, { shouldValidate: value !== "" || getFieldState(path).invalid });
      return true;
    };
    fields.forEach((field, index) => {
      if (ownDetails[field.id]) return;
      sync(`companions.${index}.emergencyContactName`, mainEmergencyName || "");
      const countryChanged = sync(
        `companions.${index}.emergencyContactCountry`,
        mainEmergencyCountry,
      );
      const phoneChanged = sync(
        `companions.${index}.emergencyContactPhone`,
        mainEmergencyPhone || "",
      );
      if (countryChanged && !phoneChanged) {
        void trigger(`companions.${index}.emergencyContactPhone`);
      }
      sync(`companions.${index}.boardingPoint`, mainBoardingPoint || "");
    });
  }, [
    fields,
    ownDetails,
    mainEmergencyName,
    mainEmergencyPhone,
    mainEmergencyCountry,
    mainBoardingPoint,
    getValues,
    getFieldState,
    setValue,
    trigger,
  ]);

  // Mientras el contacto del titular sea inválido, su propio error ya se ve en su paso: bajo la
  // casilla del acompañante solo se avisa lo propio (p. ej., que es su mismo WhatsApp).
  const mainEmergencyHasErrors = Boolean(
    errors.mainClient?.emergencyContactName || errors.mainClient?.emergencyContactPhone,
  );

  const isStrictlySingle = maxAllowedCompanions === 0;
  const canAddMore = maxAllowedCompanions === undefined || fields.length < maxAllowedCompanions;

  const handleCompanionPhoneBlur = async (
    index: number,
    fieldId: string,
    phoneValue: string,
  ): Promise<void> => {
    // El esquema compara el WhatsApp con el contacto de emergencia (puede estar oculto si se usa el
    // del titular): sin revalidarlo, el error quedaría sin mostrarse.
    void trigger(`companions.${index}.emergencyContactPhone`);
    const phone = toE164(phoneValue, getValues(`companions.${index}.whatsappCountry`));
    if (!phone || foundCompanions[fieldId]) return;

    const traveler = await lookupTraveler(phone);
    if (traveler) {
      // El correo "N/A" de un menor cuenta como vacío (regla 3).
      const email = traveler.email && traveler.email !== "N/A" ? traveler.email : "";
      const birthDate = traveler.birthDate || "";
      const emergencyPhone = parseStoredPhone(
        traveler.emergencyContactPhone,
        null,
        mainEmergencyCountry,
      );
      setValue(`companions.${index}.fullName`, traveler.fullName, { shouldValidate: true });
      setValue(`companions.${index}.email`, email, { shouldValidate: true });
      setValue(`companions.${index}.birthDate`, birthDate, { shouldValidate: true });
      setFoundCompanions((prev) => ({
        ...prev,
        [fieldId]: {
          hasEmail: email !== "",
          hasBirthDate: birthDate !== "",
          emergencyContactName: traveler.emergencyContactName || "",
          emergencyContactPhone: emergencyPhone.nationalNumber,
          emergencyContactCountry: emergencyPhone.country,
        },
      }));
      toast.success(`Acompañante ${index + 1} encontrado`, {
        description: "Se cargaron sus datos históricos.",
      });
    }
  };

  /** Cambia el país de un teléfono del acompañante y revalida su número. */
  const setCompanionCountry = (
    index: number,
    field: "whatsapp" | "emergency",
    country: PhoneCountry,
  ): void => {
    if (field === "whatsapp") {
      setValue(`companions.${index}.whatsappCountry`, country, { shouldDirty: true });
      // El esquema compara el WhatsApp con el contacto de emergencia: se revalidan los dos.
      void trigger([
        `companions.${index}.whatsappPhone`,
        `companions.${index}.emergencyContactPhone`,
      ]);
    } else {
      setValue(`companions.${index}.emergencyContactCountry`, country, { shouldDirty: true });
      void trigger(`companions.${index}.emergencyContactPhone`);
    }
  };

  /** Acompañante nuevo: copia el punto y el contacto de emergencia del titular (atajo marcado). */
  const appendCompanion = (): void => {
    append({
      fullName: "",
      whatsappPhone: "",
      whatsappCountry: mainWhatsappCountry,
      email: "",
      birthDate: "",
      emergencyContactName: mainEmergencyName || "",
      emergencyContactPhone: mainEmergencyPhone || "",
      emergencyContactCountry: mainEmergencyCountry,
      passengerType: PASSENGER_TYPE.ADULT,
      boardingPoint: mainBoardingPoint || "",
    });
  };

  const handleAddCompanion = (): void => {
    appendCompanion();
    onCompanionAdded(fields.length);
  };

  const handleRemoveCompanion = (index: number): void => {
    remove(index);
    if (fields.length === 1) {
      setValue("hasCompanions", false, { shouldValidate: true, shouldDirty: true });
    }
    onCompanionRemoved(index);
  };

  /** Atajo grupal: marcado copia el punto y el contacto del titular; desmarcado, los propios. */
  const handleSameDetailsChange = (index: number, fieldId: string, checked: boolean): void => {
    const found = foundCompanions[fieldId];
    setOwnDetails((prev) => ({ ...prev, [fieldId]: !checked }));
    if (checked) {
      setValue(`companions.${index}.boardingPoint`, mainBoardingPoint || "", {
        shouldValidate: true,
      });
    }
    // Marcado: el contacto del titular. Desmarcado: el propio del acompañante encontrado por
    // WhatsApp o vacío. El punto de abordaje desmarcado conserva el actual para solo cambiarlo.
    const contact = checked
      ? {
          name: mainEmergencyName || "",
          phone: mainEmergencyPhone || "",
          country: mainEmergencyCountry,
        }
      : {
          name: found?.emergencyContactName ?? "",
          phone: found?.emergencyContactPhone ?? "",
          country: found?.emergencyContactCountry ?? mainEmergencyCountry,
        };
    setValue(`companions.${index}.emergencyContactName`, contact.name, {
      shouldValidate: checked,
    });
    setValue(`companions.${index}.emergencyContactCountry`, contact.country);
    setValue(`companions.${index}.emergencyContactPhone`, contact.phone, {
      shouldValidate: checked,
    });
  };

  const mappedPoints = boardingPoints.map((point) => ({
    id: `${point.location} (${point.time})`,
    name: point.location,
    reference: "Punto de abordaje",
    time: point.time,
  }));

  return (
    <>
      <div
        hidden={!showGroupChoice}
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-slate-900">¿Cómo viajas esta vez?</h3>
          <p className="text-base text-slate-600">
            Elige si registras a las personas que te acompañan en este grupo.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-pressed={!hasCompanions}
            onClick={() => {
              setValue("hasCompanions", false, { shouldValidate: true, shouldDirty: true });
              remove();
            }}
            className={`flex min-h-[72px] flex-col items-center justify-center rounded-xl border-2 p-4 transition-all ${
              !hasCompanions
                ? "border-indigo-600 bg-indigo-50/60 font-bold text-indigo-700 shadow-sm"
                : "border-slate-200 bg-white font-medium text-slate-600 hover:bg-slate-50"
            }`}
          >
            <User
              className={`mb-1 h-6 w-6 ${!hasCompanions ? "text-indigo-600" : "text-slate-400"}`}
            />
            <span className="text-base">Viajo solo</span>
          </button>

          <button
            type="button"
            aria-pressed={Boolean(hasCompanions)}
            disabled={isStrictlySingle}
            onClick={() => {
              setValue("hasCompanions", true, { shouldValidate: true, shouldDirty: true });
              if (fields.length === 0) appendCompanion();
            }}
            className={`flex min-h-[72px] flex-col items-center justify-center rounded-xl border-2 p-4 transition-all ${
              hasCompanions
                ? "border-indigo-600 bg-indigo-50/60 font-bold text-indigo-700 shadow-sm"
                : isStrictlySingle
                  ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-50"
                  : "border-slate-200 bg-white font-medium text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Users
              className={`mb-1 h-6 w-6 ${hasCompanions ? "text-indigo-600" : "text-slate-400"}`}
            />
            <span className="text-base">Viajo acompañado</span>
          </button>
        </div>

        {hasCompanions && fields.length > 0 && (
          <p className="rounded-lg bg-indigo-50 px-3 py-2 text-base text-indigo-900">
            Pulsa <strong>Siguiente</strong> para registrar a tu{" "}
            {fields.length === 1 ? "acompañante" : `${fields.length} acompañantes`}, uno por uno.
          </p>
        )}
      </div>

      {hasCompanions &&
        fields.map((field, index) => {
          const found = foundCompanions[field.id];
          const isLocked = !!found;
          const isActive = index === activeCompanionIndex;
          const emergencyNameError = errors.companions?.[index]?.emergencyContactName?.message;
          const emergencyPhoneError = errors.companions?.[index]?.emergencyContactPhone?.message;
          const isSameDetails = !ownDetails[field.id];
          const currentCompanion = watchedCompanions[index] || field;
          const isAdult = currentCompanion.passengerType === PASSENGER_TYPE.ADULT;
          const ageHint = getPassengerTypeAgeHint(
            currentCompanion.passengerType,
            currentCompanion.birthDate,
          );

          return (
            <div
              key={field.id}
              hidden={!isActive}
              {...{ [ACTIVE_STEP_ATTRIBUTE]: isActive ? "true" : undefined }}
              data-companion-card=""
              className="relative space-y-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold text-slate-900">Acompañante {index + 1}</span>
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-sm font-semibold text-emerald-800">
                      <Lock className="h-3.5 w-3.5 text-emerald-600" /> Verificado
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Quitar al acompañante ${index + 1}`}
                  className="min-h-[48px] gap-1.5 px-3 text-base text-slate-500 hover:bg-red-50 hover:text-red-600"
                  onClick={() => handleRemoveCompanion(index)}
                >
                  <Trash2 className="h-5 w-5" /> Quitar
                </Button>
              </div>

              {/* Categoría Adulto / Niño */}
              <Controller
                control={control}
                name={`companions.${index}.passengerType`}
                render={({ field }) => (
                  <PassengerTypeSwitch
                    value={field.value as PassengerCategory}
                    onChange={(val) => {
                      field.onChange(val);
                      if (val === PASSENGER_TYPE.CHILD) {
                        setValue(`companions.${index}.email`, "", { shouldValidate: true });
                      }
                      // Las reglas dependen del tipo (WhatsApp, correo, mensaje del contacto de
                      // emergencia): solo se revalidan los campos que ya tenían error.
                      const stale = (
                        ["whatsappPhone", "email", "emergencyContactPhone"] as const
                      ).filter((name) => getFieldState(`companions.${index}.${name}`).invalid);
                      if (stale.length > 0) {
                        void trigger(stale.map((name) => `companions.${index}.${name}` as const));
                      }
                    }}
                  />
                )}
              />

              <div className="space-y-1.5">
                <Label
                  htmlFor={`companion-${index}-fullname`}
                  className="text-sm font-semibold text-slate-700"
                >
                  Nombre Completo *
                </Label>
                <Input
                  id={`companion-${index}-fullname`}
                  autoComplete="off"
                  autoCapitalize="words"
                  {...register(`companions.${index}.fullName`)}
                  disabled={isLocked}
                  placeholder="Ej. Lizeth Colorado"
                  className={INPUT_CLASS}
                />
                {errors.companions?.[index]?.fullName && (
                  <FormFieldError>{errors.companions[index]?.fullName?.message}</FormFieldError>
                )}
              </div>

              {/* WhatsApp: siempre visible. Obligatorio para Adulto, opcional para Niño. */}
              <div className="space-y-1.5">
                <Label
                  htmlFor={`companion-${index}-whatsappphone`}
                  className="text-sm font-semibold text-slate-700"
                >
                  WhatsApp{" "}
                  {isAdult ? "*" : <span className="font-normal text-slate-500">(Opcional)</span>}
                </Label>
                <PhoneField
                  id={`companion-${index}-whatsappphone`}
                  registration={register(`companions.${index}.whatsappPhone`, {
                    deps: [`companions.${index}.emergencyContactPhone`],
                  })}
                  country={currentCompanion.whatsappCountry ?? mainWhatsappCountry}
                  onCountryChange={(country) => setCompanionCountry(index, "whatsapp", country)}
                  placeholder="Número"
                  aria-label={`WhatsApp del acompañante ${index + 1}`}
                  invalid={Boolean(errors.companions?.[index]?.whatsappPhone)}
                  disabled={isLocked}
                  inputClassName={INPUT_CLASS}
                  onBlur={(value) => handleCompanionPhoneBlur(index, field.id, value)}
                />
                {errors.companions?.[index]?.whatsappPhone && (
                  <FormFieldError>
                    {errors.companions?.[index]?.whatsappPhone?.message}
                  </FormFieldError>
                )}
              </div>

              {/* Correo: solo adultos. */}
              {isAdult && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor={`companion-${index}-email`}
                    className="text-sm font-semibold text-slate-700"
                  >
                    Correo electrónico{" "}
                    <span className="font-normal text-slate-500">(opcional)</span>
                  </Label>
                  <Input
                    id={`companion-${index}-email`}
                    autoComplete="off"
                    {...register(`companions.${index}.email`)}
                    type="email"
                    placeholder="correo@ejemplo.com"
                    disabled={!!found?.hasEmail}
                    className={INPUT_CLASS}
                  />
                  {errors.companions?.[index]?.email && (
                    <FormFieldError>{errors.companions?.[index]?.email?.message}</FormFieldError>
                  )}
                </div>
              )}

              {/* Fecha de nacimiento (obligatoria para ambos). */}
              <div className="space-y-1.5">
                <Label
                  htmlFor={`companion-${index}-birthdate`}
                  className="text-sm font-semibold text-slate-700"
                >
                  Fecha de Nacimiento *
                </Label>
                <Controller
                  control={control}
                  name={`companions.${index}.birthDate`}
                  render={({ field: dateField, fieldState }) => (
                    <BirthDateSelect
                      id={`companion-${index}-birthdate`}
                      value={dateField.value ?? ""}
                      onChange={dateField.onChange}
                      onBlur={dateField.onBlur}
                      disabled={!!found?.hasBirthDate}
                      invalid={fieldState.invalid}
                    />
                  )}
                />
                {errors.companions?.[index]?.birthDate && (
                  <FormFieldError>{errors.companions[index]?.birthDate?.message}</FormFieldError>
                )}
                {/* Aviso, no bloquea: la edad no coincide con Adulto / Niño. */}
                {ageHint && <p className="text-sm text-amber-700">{ageHint}</p>}
              </div>

              {/* Atajo grupal: punto de abordaje y contacto de emergencia del titular. */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
                <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-base font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isSameDetails}
                    onChange={(event) =>
                      handleSameDetailsChange(index, field.id, event.target.checked)
                    }
                    className="h-6 w-6 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Usar el mismo punto de abordaje y contacto de emergencia del titular
                </label>

                {/* Con la casilla marcada los campos no se ven, pero pueden ser inválidos (p. ej., el
                    titular puso de emergencia al propio acompañante): el error debe verse. */}
                {isSameDetails &&
                  !mainEmergencyHasErrors &&
                  Boolean(mainEmergencyName || mainEmergencyPhone) &&
                  (emergencyNameError || emergencyPhoneError) && (
                    <FormFieldError className="text-sm">
                      {emergencyPhoneError ?? emergencyNameError} Desmarca la casilla para capturar
                      otro contacto.
                    </FormFieldError>
                  )}

                {!isSameDetails && (
                  <div className="space-y-4 border-t border-slate-200 pt-3">
                    <Controller
                      control={control}
                      name={`companions.${index}.boardingPoint`}
                      render={({ field: pointField, fieldState }) => (
                        <PickupPointSelector
                          points={mappedPoints}
                          value={pointField.value}
                          onChange={pointField.onChange}
                          error={fieldState.error?.message}
                        />
                      )}
                    />
                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`companion-${index}-emergencyname`}
                        className="text-sm font-semibold text-slate-700"
                      >
                        Contacto de Emergencia *
                      </Label>
                      <Input
                        id={`companion-${index}-emergencyname`}
                        autoCapitalize="words"
                        {...register(`companions.${index}.emergencyContactName`)}
                        placeholder="Nombre del familiar"
                        className={INPUT_CLASS}
                      />
                      {errors.companions?.[index]?.emergencyContactName && (
                        <FormFieldError>
                          {errors.companions?.[index]?.emergencyContactName.message}
                        </FormFieldError>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`companion-${index}-emergencyphone`}
                        className="text-sm font-semibold text-slate-700"
                      >
                        Teléfono de Emergencia *
                      </Label>
                      <PhoneField
                        id={`companion-${index}-emergencyphone`}
                        registration={register(`companions.${index}.emergencyContactPhone`)}
                        country={currentCompanion.emergencyContactCountry ?? mainEmergencyCountry}
                        onCountryChange={(country) =>
                          setCompanionCountry(index, "emergency", country)
                        }
                        placeholder="Teléfono"
                        aria-label={`Teléfono de emergencia del acompañante ${index + 1}`}
                        invalid={Boolean(errors.companions?.[index]?.emergencyContactPhone)}
                        inputClassName={INPUT_CLASS}
                      />
                      {errors.companions?.[index]?.emergencyContactPhone && (
                        <FormFieldError>
                          {errors.companions?.[index]?.emergencyContactPhone.message}
                        </FormFieldError>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {canAddMore && index === fields.length - 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddCompanion}
                  className="min-h-[48px] w-full border-2 border-dashed border-indigo-200 bg-indigo-50/50 text-base font-semibold text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50"
                >
                  <Plus className="mr-2 h-5 w-5" /> Añadir otro acompañante
                </Button>
              )}
            </div>
          );
        })}
    </>
  );
}
