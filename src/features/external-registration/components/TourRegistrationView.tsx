"use client";

import { useEffect, useRef, useState, type BaseSyntheticEvent, type ReactNode } from "react";
import {
  useForm,
  useFormState,
  FormProvider,
  useWatch,
  Controller,
  type FieldErrors,
  type FieldPath,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Cake,
  Clock,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Save,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  ADULT_AGE,
  formatBirthdateAndAge,
  formatPickupTime,
  hasReachedAge,
} from "@/shared/utils/tour-date.util";
import { Badge } from "@/components/ui/badge";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { MinorTravelAlert } from "@/components/shared/MinorTravelAlert";
import {
  bookingFormSchema,
  toPublicRegisterInput,
  type BookingInput,
} from "../schemas/booking.schema";
import type { HolderPrefillOutput } from "../schemas/holder-verification.schema";
import { ACTIVE_STEP_ATTRIBUTE, CompanionsManager } from "./CompanionsManager";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import type { ApiIssue } from "@/lib/api-issue";
import { useCreateBooking } from "../hooks/useBookings";
import { PublicBookingLayout } from "@/components/layout/public/PublicBookingLayout";
import { TourSummaryCard } from "./TourSummaryCard";
import { PickupPointSelector } from "./PickupPointSelector";
import { RegistrationFooter } from "./RegistrationFooter";
import { PoliciesCheckbox } from "./PoliciesCheckbox";
import { PoliciesConsentModal } from "./PoliciesConsentModal";
import { BirthDateSelect } from "./BirthDateSelect";
import { isApiError } from "@/lib/api-error";
import { FormFieldError, scrollToFirstFormError } from "./FormFieldError";
import {
  HOLDER_ERROR_CODE,
  PASSENGER_TYPE,
  type Currency,
} from "@/shared/constants/domain.constants";
import { PhoneField } from "@/components/shared/PhoneField";
import { SimplifiedPrivacyNotice } from "@/components/shared/SimplifiedPrivacyNotice";
import {
  formatPhoneForDisplay,
  getStoredPhoneCountry,
  parseStoredPhone,
  toE164,
  type PhoneCountry,
} from "@/shared/utils/phone.util";
import {
  forgetRegistrationData,
  readRegistrationDraft,
  saveRegistrationDraft,
} from "../utils/registration-storage.util";
import { getFirstErrorStep, mapRegisterIssues } from "../utils/register-issues.util";

const INPUT_CLASS = "h-12 text-base";
const LOCKED_INPUT_CLASS =
  "h-12 cursor-not-allowed border-slate-200 bg-slate-100/80 text-base font-semibold text-slate-700";

interface TourRegistrationViewProps {
  token: string;
  boardingPoints: { id: string; location: string; time: string }[];
  tourInfo: {
    title: string;
    departureDateTime: string;
    /** Moneda del tour (la envía la API en PENDING_REGISTRATION). */
    currency?: Currency;
    reservedSeats?: number;
    priceTotalPerPassenger?: number;
    depositPerPassenger?: number | null;
  };
  agencyName: string;
  /** Enlace al aviso de privacidad de la agencia (null si no lo ha capturado). */
  agencyPrivacyNoticeUrl?: string | null;
  /** Domicilio de la agencia (`meta.agency.address`), para el aviso de privacidad simplificado. */
  agencyAddress?: string | null;
  /** Políticas generales de la agencia (texto plano; null si no las ha capturado). */
  agencyPolicies?: string | null;
  /** Logotipo de la agencia (`meta.agency.logoPath` del Magic Link). */
  agencyLogoPath?: string | null;
  /** WhatsApp de la agencia (`meta.agency.phone`), para el pie común. */
  agencyPhone?: string | null;
  /** Datos guardados del titular: llegan solo tras verificar su WhatsApp (`verify-holder`). */
  prefillData: HolderPrefillOutput;
  /** Token de la verificación del titular (`X-Holder-Token` de la búsqueda y del registro). */
  holderAccessToken: string;
  /** La API rechazó el token del titular: se borra la sesión y se vuelve a la verificación. */
  onHolderSessionExpired: () => void;
}

/**
 * Registro del grupo en el Magic Link, **paso a paso** (una persona por pantalla): titular,
 * cada acompañante y, al final, la revisión con la declaración y el aviso de privacidad.
 * "Siguiente" valida solo los campos del paso; lo capturado se guarda como borrador en el
 * navegador y se recupera al volver (p. ej., tras preguntar por WhatsApp un dato de un acompañante).
 */
export function TourRegistrationView({
  token,
  boardingPoints,
  tourInfo,
  agencyName,
  agencyPrivacyNoticeUrl,
  agencyAddress = null,
  agencyPolicies,
  agencyLogoPath,
  agencyPhone,
  prefillData,
  holderAccessToken,
  onHolderSessionExpired,
}: TourRegistrationViewProps) {
  const router = useRouter();
  const [isPoliciesModalOpen, setIsPoliciesModalOpen] = useState(false);
  const { mutateAsync: createBooking, isPending } = useCreateBooking();
  const [draft] = useState(() => readRegistrationDraft(token));
  const [step, setStep] = useState(draft?.step ?? 0);
  /** Paso actual para el borrador (lo lee la suscripción del formulario, fuera del render). */
  const stepRef = useRef(step);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  // Solo se bloquean los datos que llegaron guardados (los respeta la API, regla 3). El WhatsApp
  // del titular es el que acaba de verificar.
  const isMainClientFound = Boolean(prefillData.fullName);
  const isEmailLocked = isMainClientFound && Boolean(prefillData.email);
  const isBirthDateLocked = isMainClientFound && Boolean(prefillData.birthDate);
  const maxAllowedCompanions = tourInfo.reservedSeats ? tourInfo.reservedSeats - 1 : undefined;

  // País inicial: el del teléfono de la agencia (México si no tiene); el de emergencia sigue al del
  // titular. Los teléfonos precargados (E.164 o 10 dígitos anteriores) se separan en país + número.
  const prefillWhatsapp = parseStoredPhone(
    prefillData.whatsappPhone,
    prefillData.whatsappCountry,
    getStoredPhoneCountry(agencyPhone),
  );
  const prefillEmergency = parseStoredPhone(
    prefillData.emergencyContactPhone,
    prefillData.emergencyContactCountry,
    prefillWhatsapp.country,
  );
  const isWhatsappLocked = Boolean(prefillWhatsapp.nationalNumber);
  const draftMain = draft?.values.mainClient;
  // Los lugares actuales mandan: si la agencia liberó lugares se recortan los acompañantes sobrantes;
  // si agregó, los nuevos se capturan desde cero ("Añadir otro acompañante").
  const draftCompanions = draft?.values.companions.slice(0, maxAllowedCompanions) ?? [];

  const methods = useForm<BookingInput>({
    resolver: zodResolver(bookingFormSchema),
    mode: "onChange",
    // El foco y el scroll al primer error los resuelven "Siguiente" y el envío (por paso).
    shouldFocusError: false,
    // Lo bloqueado del backend manda (WhatsApp verificado y su país, nombre, correo y fecha
    // guardados); lo editable, el borrador si tiene valor y, si no, lo guardado.
    defaultValues: {
      token,
      mainClient: {
        fullName: prefillData.fullName || draftMain?.fullName || "",
        whatsappPhone: prefillWhatsapp.nationalNumber,
        whatsappCountry: prefillWhatsapp.country,
        email: prefillData.email || draftMain?.email || "",
        emergencyContactName:
          draftMain?.emergencyContactName || prefillData.emergencyContactName || "",
        emergencyContactPhone: draftMain?.emergencyContactPhone || prefillEmergency.nationalNumber,
        emergencyContactCountry: draftMain?.emergencyContactPhone
          ? (draftMain.emergencyContactCountry ?? prefillEmergency.country)
          : prefillEmergency.country,
        birthDate: prefillData.birthDate || draftMain?.birthDate || "",
        boardingPoint: draftMain?.boardingPoint || prefillData.boardingPoint || "",
      },
      hasCompanions: Boolean(draft?.values.hasCompanions) && draftCompanions.length > 0,
      companions: draftCompanions.map((companion) => ({
        fullName: companion.fullName,
        whatsappPhone: companion.whatsappPhone,
        whatsappCountry: companion.whatsappCountry ?? prefillWhatsapp.country,
        email: companion.email,
        birthDate: companion.birthDate,
        emergencyContactName: companion.emergencyContactName,
        emergencyContactPhone: companion.emergencyContactPhone,
        emergencyContactCountry: companion.emergencyContactCountry ?? prefillEmergency.country,
        passengerType: companion.passengerType,
        boardingPoint: companion.boardingPoint,
      })),
      privacyNoticeAccepted: false,
    },
  });
  const { errors } = useFormState({ control: methods.control });

  // Borrador automático: cada cambio se guarda en el navegador (sistema externo, por eso un efecto).
  useEffect(() => {
    return methods.subscribe({
      formState: { values: true },
      // `getValues()` y no `values` del aviso: en los campos de acompañantes el aviso puede llegar
      // antes de que el arreglo tenga la última tecla.
      callback: () => saveRegistrationDraft(token, methods.getValues(), stepRef.current),
    });
  }, [methods, token]);

  /**
   * Revalida un campo ligado a otro (WhatsApp ↔ contacto de emergencia) solo si el viajero ya lo
   * llenó o ya tiene error: validarlo vacío pintaría un error en un campo al que aún no llega.
   */
  const revalidateIfFilled = (...names: ("whatsappPhone" | "emergencyContactPhone")[]): void => {
    const pending = names
      .map((name) => `mainClient.${name}` as const)
      .filter((path) => methods.getValues(path)?.trim() || methods.getFieldState(path).invalid);
    if (pending.length > 0) void methods.trigger(pending);
  };

  const whatsappCountry = useWatch({
    control: methods.control,
    name: "mainClient.whatsappCountry",
  });
  const emergencyCountry = useWatch({
    control: methods.control,
    name: "mainClient.emergencyContactCountry",
  });
  const watchedMain = useWatch({ control: methods.control, name: "mainClient" });
  const watchedCompanions = useWatch({ control: methods.control, name: "companions" }) || [];
  const hasCompanions = useWatch({ control: methods.control, name: "hasCompanions" });

  const companionCount = hasCompanions ? watchedCompanions.length : 0;
  const totalSteps = companionCount + 2;
  const reviewStep = totalSteps - 1;
  const currentStep = Math.min(step, reviewStep);
  const activeCompanionIndex = currentStep > 0 && currentStep < reviewStep ? currentStep - 1 : null;
  const stepTitle =
    currentStep === 0
      ? "Tus datos (Titular)"
      : currentStep === reviewStep
        ? "Revisa y confirma"
        : `Acompañante ${currentStep}`;

  const currentPassengersCount = 1 + companionCount;
  // Aviso de menores (Art. 58, fr. X Ter, LGT): algún acompañante es Niño o menor de 18 por su fecha.
  const isMinorCompanion = (companion: (typeof watchedCompanions)[number] | undefined): boolean =>
    companion?.passengerType === PASSENGER_TYPE.CHILD ||
    (/^\d{4}-\d{2}-\d{2}$/.test(companion?.birthDate ?? "") &&
      !hasReachedAge(companion!.birthDate, ADULT_AGE));
  const hasMinorCompanion =
    companionCount > 0 && watchedCompanions.slice(0, companionCount).some(isMinorCompanion);
  const lockedSeats = tourInfo.reservedSeats || currentPassengersCount;

  const mappedPoints = boardingPoints.map((point) => ({
    id: `${point.location} (${point.time})`,
    name: point.location,
    reference: "Punto de abordaje",
    time: point.time,
  }));
  const findBoardingPoint = (value: string | undefined) =>
    mappedPoints.find((candidate) => candidate.id === value) ?? null;

  /** Lleva a un paso, guarda el borrador y pone el foco en el título del paso (y lo muestra). */
  const goToStep = (next: number): void => {
    stepRef.current = next;
    setStep(next);
    saveRegistrationDraft(token, methods.getValues(), next);
    requestAnimationFrame(() => {
      stepHeadingRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      stepHeadingRef.current?.focus({ preventScroll: true });
    });
  };

  /** Lleva al primer error del paso visible (el título ya cambió si se cambió de paso). */
  const showFirstStepError = (): void => {
    requestAnimationFrame(() =>
      scrollToFirstFormError(
        document.querySelector(`[${ACTIVE_STEP_ATTRIBUTE}="true"]`) ?? document,
      ),
    );
  };

  /** "Siguiente": valida solo los campos de este paso. */
  const handleNext = async (): Promise<void> => {
    const stepFields: FieldPath<BookingInput>[] =
      activeCompanionIndex === null ? ["mainClient"] : [`companions.${activeCompanionIndex}`];
    const isValid = await methods.trigger(stepFields);
    if (isValid) goToStep(currentStep + 1);
    else showFirstStepError();
  };

  /** "Aceptar y continuar" del modal: marca la casilla obligatoria y cierra el modal. */
  const handleAcceptPolicies = (): void => {
    methods.setValue("privacyNoticeAccepted", true, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    setIsPoliciesModalOpen(false);
  };

  const onSubmit = async (formData: BookingInput): Promise<void> => {
    // Enter dentro del formulario también envía: sin esto, un doble envío daba un 409 falso.
    if (isPending) return;
    try {
      // Los teléfonos viajan en E.164 con su país.
      await createBooking({ booking: toPublicRegisterInput(formData), holderAccessToken });
      forgetRegistrationData(token);
      router.refresh();
    } catch (error) {
      // El hook ya mostró el aviso.
      if (!isApiError(error)) return;
      if (
        error.code === HOLDER_ERROR_CODE.HOLDER_TOKEN_INVALID ||
        error.code === HOLDER_ERROR_CODE.HOLDER_PHONE_MISMATCH
      ) {
        // La verificación venció o no corresponde al WhatsApp enviado: se vuelve a confirmar el
        // número; el borrador se conserva.
        onHolderSessionExpired();
      } else if (error.status === 409) {
        // La reserva ya cambió de estado (p. ej. se registró desde otra pestaña): se recarga.
        forgetRegistrationData(token);
        router.refresh();
      } else if (error.status === 400) {
        showServerFieldErrors(error.issues ?? []);
      }
    }
  };

  /**
   * Un 400 con `issues`: cada error se pone junto a su campo (tipo `server`; se limpia al editarlo
   * porque el formulario revalida al cambiar) y el formulario salta al paso del primero. Los que
   * no tienen campo solo van en el aviso que ya mostró el hook.
   */
  const showServerFieldErrors = (issues: readonly ApiIssue[]): void => {
    const fieldErrors = mapRegisterIssues(issues, companionCount);
    const firstStep = getFirstErrorStep(fieldErrors);
    if (firstStep === null) return;
    fieldErrors.forEach(({ field, message }) => {
      methods.setError(field, { type: "server", message });
    });
    if (firstStep !== currentStep) goToStep(firstStep);
    showFirstStepError();
  };

  /** Envío con errores: dice dónde están (titular, acompañante N) y lleva al primero. */
  const handleInvalidSubmit = (formErrors: FieldErrors<BookingInput>): void => {
    const pending: string[] = [];
    let firstStepWithError: number | null = formErrors.mainClient ? 0 : null;
    if (formErrors.mainClient) pending.push("Titular");
    formErrors.companions?.forEach?.((companionErrors, index) => {
      if (!companionErrors) return;
      pending.push(`Acompañante ${index + 1}`);
      firstStepWithError ??= index + 1;
    });
    if (formErrors.privacyNoticeAccepted) pending.push("Aviso de privacidad");
    toast.error("Revisa los campos marcados en rojo", {
      description: pending.length > 0 ? `Pendiente en: ${pending.join(", ")}.` : undefined,
    });
    if (firstStepWithError !== null && firstStepWithError !== currentStep) {
      goToStep(firstStepWithError);
    }
    showFirstStepError();
  };

  // Envuelto en una función: `handleSubmit` se arma solo al enviar (los manejadores leen refs).
  const submitForm = (event?: BaseSyntheticEvent): Promise<void> =>
    methods.handleSubmit(onSubmit, handleInvalidSubmit)(event);
  const isReviewStep = currentStep === reviewStep;

  return (
    // md:pb-28: espacio para la barra fija inferior (RegistrationFooter), que solo es fija desde
    // `md`; en celular va al final del formulario para que el teclado de iOS no la suba.
    <PublicBookingLayout
      className="md:pb-28"
      headerProps={{
        agencyName,
        agencyLogoPath,
        statusBadgeText: "Registro de viajeros",
        statusVariant: "brand",
        tourTitle: tourInfo.title,
        departureDate: tourInfo.departureDateTime,
      }}
      footerProps={{
        agencyName,
        agencyWhatsApp: agencyPhone,
        whatsappMessage: `Hola, tengo dudas con el registro de mi reservación para "${tourInfo.title}".`,
      }}
    >
      <FormProvider {...methods}>
        <form
          // Enter en un paso intermedio avanza en lugar de enviar.
          onSubmit={(event) => {
            if (isReviewStep) return submitForm(event);
            event.preventDefault();
            void handleNext();
          }}
          className="space-y-5"
          noValidate={true}
          suppressHydrationWarning
        >
          <TourSummaryCard
            tour={{
              priceTotalPerPassenger: tourInfo.priceTotalPerPassenger || 0,
              depositPerPassenger: tourInfo.depositPerPassenger,
              currency: tourInfo.currency,
            }}
            lockedSeatsCount={lockedSeats}
          />

          {/* Progreso: "Paso X de N" con el nombre del paso. */}
          <div className="space-y-2">
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="text-lg font-bold text-slate-900 outline-none"
            >
              Paso {currentStep + 1} de {totalSteps}: {stepTitle}
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Save className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Tu avance se guarda solo en este navegador o celular por 7 días y se borra al
              completar el registro.
            </p>
            <div
              aria-hidden="true"
              className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${((currentStep + 1) / totalSteps) * 100}%` }}
              />
            </div>
          </div>

          {/* PASO 1: titular */}
          <div hidden={currentStep !== 0} className="space-y-5">
            <section
              {...{ [ACTIVE_STEP_ATTRIBUTE]: currentStep === 0 ? "true" : undefined }}
              className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6"
            >
              {isMainClientFound && (
                // Para un viajero que ya existía, la agencia conserva los datos registrados y solo
                // se completan los campos que le falten (decisión del PM, 2026-11-14).
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  Ya tienes datos registrados con {agencyName}: se conservarán y solo se completarán
                  los que falten. Para corregirlos, contacta a la agencia.
                </p>
              )}

              <div className="space-y-1.5">
                <Label
                  htmlFor="titular-mainclient-whatsappphone"
                  className="text-sm font-semibold text-slate-700"
                >
                  Teléfono de WhatsApp *
                </Label>
                <PhoneField
                  autoComplete="tel-national"
                  id="titular-mainclient-whatsappphone"
                  registration={methods.register("mainClient.whatsappPhone", {
                    onChange: () => revalidateIfFilled("emergencyContactPhone"),
                  })}
                  country={whatsappCountry}
                  onCountryChange={(country: PhoneCountry) => {
                    methods.setValue("mainClient.whatsappCountry", country, { shouldDirty: true });
                    revalidateIfFilled("whatsappPhone", "emergencyContactPhone");
                  }}
                  placeholder="Ej. 2281234567"
                  aria-label="Teléfono de WhatsApp"
                  invalid={Boolean(errors.mainClient?.whatsappPhone)}
                  disabled={isWhatsappLocked}
                  inputClassName={isWhatsappLocked ? LOCKED_INPUT_CLASS : INPUT_CLASS}
                />
                {isWhatsappLocked && (
                  <p className="flex items-center gap-1.5 text-sm text-emerald-700">
                    <Lock className="h-4 w-4" aria-hidden="true" /> Número confirmado
                  </p>
                )}
                {errors.mainClient?.whatsappPhone && (
                  <FormFieldError>{errors.mainClient.whatsappPhone.message}</FormFieldError>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="titular-mainclient-fullname"
                  className="text-sm font-semibold text-slate-700"
                >
                  Nombre Completo *
                </Label>
                <Input
                  id="titular-mainclient-fullname"
                  autoComplete="name"
                  autoCapitalize="words"
                  {...methods.register("mainClient.fullName")}
                  readOnly={isMainClientFound}
                  placeholder="Nombre y Apellidos"
                  className={isMainClientFound ? LOCKED_INPUT_CLASS : `${INPUT_CLASS} bg-white`}
                />
                {errors.mainClient?.fullName && (
                  <FormFieldError>{errors.mainClient.fullName.message}</FormFieldError>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="titular-mainclient-email"
                  className="text-sm font-semibold text-slate-700"
                >
                  Correo electrónico <span className="font-normal text-slate-500">(opcional)</span>
                </Label>
                <Input
                  id="titular-mainclient-email"
                  autoComplete="email"
                  {...methods.register("mainClient.email")}
                  type="email"
                  placeholder="correo@ejemplo.com"
                  disabled={isEmailLocked}
                  className={isEmailLocked ? LOCKED_INPUT_CLASS : `${INPUT_CLASS} bg-white`}
                />
                {errors.mainClient?.email && (
                  <FormFieldError>{errors.mainClient.email.message}</FormFieldError>
                )}
              </div>

              {/* Fecha de nacimiento del titular (sin notas médicas: LFPDPPP, regla 25). */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="titular-mainclient-birthdate"
                  className="text-sm font-semibold text-slate-700"
                >
                  Fecha de Nacimiento *
                </Label>
                <Controller
                  control={methods.control}
                  name="mainClient.birthDate"
                  render={({ field, fieldState }) => (
                    <BirthDateSelect
                      id="titular-mainclient-birthdate"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={isBirthDateLocked}
                      invalid={fieldState.invalid}
                      isOwnBirthDate
                    />
                  )}
                />
                {errors.mainClient?.birthDate && (
                  <FormFieldError>{errors.mainClient.birthDate.message}</FormFieldError>
                )}
              </div>

              <Controller
                control={methods.control}
                name="mainClient.boardingPoint"
                render={({ field, fieldState }) => (
                  <PickupPointSelector
                    points={mappedPoints}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                  />
                )}
              />

              <div className="space-y-4 border-t pt-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="titular-mainclient-emergencycontactnam"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Contacto de Emergencia *
                  </Label>
                  <Input
                    id="titular-mainclient-emergencycontactnam"
                    autoCapitalize="words"
                    {...methods.register("mainClient.emergencyContactName")}
                    placeholder="Nombre del familiar"
                    className={`${INPUT_CLASS} bg-white`}
                  />
                  {errors.mainClient?.emergencyContactName && (
                    <FormFieldError>
                      {errors.mainClient.emergencyContactName.message}
                    </FormFieldError>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="titular-mainclient-emergencycontactpho"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Teléfono de Emergencia *
                  </Label>
                  <PhoneField
                    id="titular-mainclient-emergencycontactpho"
                    registration={methods.register("mainClient.emergencyContactPhone")}
                    country={emergencyCountry}
                    onCountryChange={(country) => {
                      methods.setValue("mainClient.emergencyContactCountry", country, {
                        shouldDirty: true,
                      });
                      revalidateIfFilled("emergencyContactPhone");
                    }}
                    placeholder="Teléfono"
                    aria-label="Teléfono de Emergencia"
                    invalid={Boolean(errors.mainClient?.emergencyContactPhone)}
                    inputClassName={`${INPUT_CLASS} bg-white`}
                  />
                  {errors.mainClient?.emergencyContactPhone && (
                    <FormFieldError>
                      {errors.mainClient.emergencyContactPhone.message}
                    </FormFieldError>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* "¿Cómo viajas?" (paso 1) y un acompañante por paso. */}
          <CompanionsManager
            boardingPoints={boardingPoints}
            maxAllowedCompanions={maxAllowedCompanions}
            holderAccessToken={holderAccessToken}
            onHolderSessionExpired={onHolderSessionExpired}
            showGroupChoice={currentStep === 0}
            activeCompanionIndex={activeCompanionIndex}
            onCompanionAdded={(index) => goToStep(index + 1)}
            onCompanionRemoved={(index) => goToStep(index)}
          />

          {/* ÚLTIMO PASO: revisión, declaración y aviso de privacidad. */}
          <section
            hidden={!isReviewStep}
            {...{ [ACTIVE_STEP_ATTRIBUTE]: isReviewStep ? "true" : undefined }}
            className="space-y-5"
          >
            <ul className="space-y-3" aria-label="Viajeros registrados">
              <ReviewPersonCard
                fullName={watchedMain?.fullName || "Titular"}
                isTitular
                roleLabel="Titular"
                isMinor={false}
                whatsapp={toE164(watchedMain?.whatsappPhone, watchedMain?.whatsappCountry)}
                email={watchedMain?.email}
                birthDate={watchedMain?.birthDate}
                boardingPoint={findBoardingPoint(watchedMain?.boardingPoint)}
                emergencyContactName={watchedMain?.emergencyContactName}
                emergencyContactPhone={toE164(
                  watchedMain?.emergencyContactPhone,
                  watchedMain?.emergencyContactCountry,
                )}
                editLabel="Editar tus datos"
                onEdit={() => goToStep(0)}
              />
              {watchedCompanions.slice(0, companionCount).map((companion, index) => (
                <ReviewPersonCard
                  key={index}
                  fullName={companion?.fullName || `Acompañante ${index + 1}`}
                  isTitular={false}
                  roleLabel={`Acompañante ${index + 1}`}
                  isMinor={isMinorCompanion(companion)}
                  whatsapp={toE164(companion?.whatsappPhone, companion?.whatsappCountry)}
                  email={companion?.email}
                  birthDate={companion?.birthDate}
                  boardingPoint={findBoardingPoint(companion?.boardingPoint)}
                  emergencyContactName={companion?.emergencyContactName}
                  emergencyContactPhone={toE164(
                    companion?.emergencyContactPhone,
                    companion?.emergencyContactCountry,
                  )}
                  editLabel={`Editar acompañante ${index + 1}`}
                  onEdit={() => goToStep(index + 1)}
                />
              ))}
            </ul>

            {hasMinorCompanion && <MinorTravelAlert />}

            {/* Políticas y aviso de privacidad (LFPDPPP): casilla obligatoria (regla 19). */}
            <Controller
              name="privacyNoticeAccepted"
              control={methods.control}
              render={({ field, fieldState }) => (
                <PoliciesCheckbox
                  checked={field.value === true}
                  onChange={(checked) => {
                    field.onChange(checked);
                    field.onBlur();
                  }}
                  onOpenModal={() => setIsPoliciesModalOpen(true)}
                  agencyName={agencyName}
                  errorMessage={fieldState.error?.message}
                />
              )}
            />

            {/* Aviso de privacidad simplificado (LFPDPPP arts. 15-16): la agencia es la responsable. */}
            <SimplifiedPrivacyNotice
              responsibleName={agencyName}
              responsibleAddress={agencyAddress}
              dataCollected="los datos de tu grupo (nombre, WhatsApp, correo, fecha de nacimiento, contacto de emergencia y punto de abordaje)"
              purpose="la gestión logística de este viaje"
              viaTripAgent
              rightsContact={`contacta a ${agencyName}`}
              fullNoticeHref={agencyPrivacyNoticeUrl || "/privacidad#viajeros"}
            />
          </section>

          {/* Navegación entre pasos (el envío final está en la barra inferior). */}
          <div className="flex gap-3">
            {currentStep > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => goToStep(currentStep - 1)}
                className="min-h-[48px] flex-1 gap-2 rounded-xl text-base font-semibold"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Anterior
              </Button>
            )}
            {!isReviewStep && (
              <Button
                type="button"
                onClick={() => void handleNext()}
                className="min-h-[48px] flex-1 gap-2 rounded-xl bg-indigo-600 text-base font-bold text-white hover:bg-indigo-700"
              >
                Siguiente <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            )}
          </div>

          <RegistrationFooter
            totalAmount={lockedSeats * (tourInfo.priceTotalPerPassenger || 0)}
            // Mismo cálculo que TourSummaryCard: anticipo por persona × lugares apartados.
            depositAmount={
              tourInfo.depositPerPassenger ? tourInfo.depositPerPassenger * lockedSeats : null
            }
            currency={tourInfo.currency}
            travelersCount={lockedSeats}
            isSubmitting={isPending}
            onSubmit={isReviewStep ? submitForm : undefined}
            stepLabel={`Paso ${currentStep + 1} de ${totalSteps}`}
            stickyOnMobile={false}
          />
        </form>
      </FormProvider>

      <PoliciesConsentModal
        isOpen={isPoliciesModalOpen}
        onClose={() => setIsPoliciesModalOpen(false)}
        onAccept={handleAcceptPolicies}
        policiesText={agencyPolicies}
        privacyNoticeUrl={agencyPrivacyNoticeUrl}
        agencyName={agencyName}
      />
    </PublicBookingLayout>
  );
}

interface ReviewPersonCardProps {
  fullName: string;
  isTitular: boolean;
  /** Badge del rol: "Titular" o "Acompañante n" (misma numeración que sus pasos). */
  roleLabel: string;
  isMinor: boolean;
  /** Teléfonos ya en E.164 (`null` si no se capturó). */
  whatsapp: string | null;
  email?: string;
  birthDate?: string;
  boardingPoint: { name: string; time: string } | null;
  emergencyContactName?: string;
  emergencyContactPhone: string | null;
  editLabel: string;
  onEdit: () => void;
}

/** Badges de la revisión: rol en la reserva (índigo / neutro) y categoría (violeta). */
const ROLE_BADGE_CLASS = {
  titular: "border-indigo-200 bg-indigo-50 text-indigo-700",
  companion: "border-slate-200 bg-slate-100 text-slate-700",
};
const CATEGORY_BADGE_CLASS = "border-violet-200 bg-violet-50 text-violet-700";

/**
 * Tarjeta de la revisión final: nombre, rol, categoría y los datos capturados en su paso, con
 * acceso directo para editarlo. Solo muestra lo que el viajero llenó (sin datos de salud, regla 25).
 */
function ReviewPersonCard({
  fullName,
  isTitular,
  roleLabel,
  isMinor,
  whatsapp,
  email,
  birthDate,
  boardingPoint,
  emergencyContactName,
  emergencyContactPhone,
  editLabel,
  onEdit,
}: ReviewPersonCardProps) {
  const birth = formatBirthdateAndAge(birthDate);
  // El correo "N/A" de un menor equivale a vacío (regla 3).
  const visibleEmail = email?.trim() && email.trim().toUpperCase() !== "N/A" ? email.trim() : null;
  const emergency = [emergencyContactName?.trim(), formatPhoneForDisplay(emergencyContactPhone)]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0 space-y-2">
          <p className="text-base leading-snug font-bold break-words text-slate-900 sm:text-lg">
            {fullName}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Badge
              variant="outline"
              className={isTitular ? ROLE_BADGE_CLASS.titular : ROLE_BADGE_CLASS.companion}
            >
              {roleLabel}
            </Badge>
            <Badge variant="outline" className={CATEGORY_BADGE_CLASS}>
              {isMinor ? "Menor" : "Adulto"}
            </Badge>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={onEdit}
          aria-label={editLabel}
          className="min-h-[44px] shrink-0 gap-1.5 px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" /> Editar
        </Button>
      </div>

      <dl className="grid gap-x-6 gap-y-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:grid-cols-2">
        <ReviewDetail
          icon={MapPin}
          label="Punto de abordaje"
          value={boardingPoint?.name ?? "Sin elegir"}
          hint={
            boardingPoint ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatPickupTime(boardingPoint.time)}
              </span>
            ) : null
          }
        />
        {whatsapp && (
          <ReviewDetail
            icon={WhatsAppIcon}
            label="WhatsApp"
            value={formatPhoneForDisplay(whatsapp)}
          />
        )}
        {visibleEmail && <ReviewDetail icon={Mail} label="Correo" value={visibleEmail} />}
        {birth && (
          <ReviewDetail
            icon={Cake}
            label="Fecha de nacimiento"
            value={birth.formattedDate}
            hint={birth.age !== null ? `${birth.age} ${birth.age === 1 ? "año" : "años"}` : null}
          />
        )}
        {emergency && (
          <ReviewDetail icon={ShieldAlert} label="Contacto de emergencia" value={emergency} />
        )}
      </dl>
    </li>
  );
}

interface ReviewDetailProps {
  icon: LucideIcon | typeof WhatsAppIcon;
  label: string;
  value: string;
  hint?: ReactNode;
}

/** Dato secundario de la tarjeta: ícono discreto, etiqueta pequeña y valor legible. */
function ReviewDetail({ icon: Icon, label, value, hint }: ReviewDetailProps) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt>
        <dd className="text-sm font-medium break-words text-slate-800">
          {value}
          {hint && <span className="ml-1.5 font-normal text-slate-500">· {hint}</span>}
        </dd>
      </div>
    </div>
  );
}
