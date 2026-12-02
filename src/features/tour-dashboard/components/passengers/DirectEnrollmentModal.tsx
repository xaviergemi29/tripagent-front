"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  FormProvider,
  useFieldArray,
  useForm,
  type FieldErrors,
  type FieldPath,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardCheck, Loader2, UserCheck, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import { scrollToFirstFormError } from "@/features/external-registration/components/FormFieldError";
import { useAgency } from "@/features/settings/hooks/useAgency";
import { useTourById } from "@/features/tours/hooks/useTours";
import { useTravelerLookup } from "@/features/travelers/hooks/useTravelers";
import { PASSENGER_TYPE, type PassengerType } from "@/shared/constants/domain.constants";
import { hasReachedAge } from "@/shared/utils/tour-date.util";
import { getStoredPhoneCountry, parseStoredPhone, toE164 } from "@/shared/utils/phone.util";
import {
  buildDirectEnrollmentFormSchema,
  type DirectEnrollmentFormInput,
  type DirectEnrollmentOutput,
  type DirectEnrollmentCompanionFormInput,
} from "../../schemas/direct-enrollment.schema";
import { useDirectEnrollment } from "../../hooks/useBookingActions";
import { buildDirectEnrollmentInput, getMaxCompanions } from "../../utils/direct-enrollment.util";
import { describeDirectEnrollmentError } from "../../utils/direct-enrollment-errors.util";
import {
  EnrollmentCompanionsStep,
  type CompanionLookupStatus,
} from "./direct-enrollment/EnrollmentCompanionsStep";
import { EnrollmentReviewStep } from "./direct-enrollment/EnrollmentReviewStep";
import { EnrollmentSuccessStep } from "./direct-enrollment/EnrollmentSuccessStep";
import {
  EnrollmentTitularStep,
  INITIAL_TITULAR_LOOKUP,
  type TitularLookupState,
} from "./direct-enrollment/EnrollmentTitularStep";

interface DirectEnrollmentModalProps {
  tourId: string;
  isOpen: boolean;
  onClose: () => void;
  /** Lugares vendibles que quedan en el tour (capacidad − ocupados). */
  freeSeatsCount: number;
}

const STEPS = [
  { title: "Titular", icon: UserCheck },
  { title: "Acompañantes", icon: Users },
  { title: "Confirmar", icon: ClipboardCheck },
  { title: "Listo", icon: UserPlus },
];
const STEP_TITULAR = 0;
const STEP_COMPANIONS = 1;
const STEP_REVIEW = 2;
const STEP_DONE = 3;

/** Ignora el envío justo después de llegar al último paso (doble clic en «Siguiente»). */
const SUBMIT_GUARD_MS = 600;

const TITULAR_STEP_FIELDS: FieldPath<DirectEnrollmentFormInput>[] = [
  "titular.whatsapp",
  "titular.fullName",
  "titular.birthDate",
  "titular.email",
  "titular.emergencyContactName",
  "titular.emergencyContactPhone",
  "titular.boardingPoint",
];

/**
 * Inscripción directa del operador (etapa 2, 2026-12-02): registra al titular y a sus acompañantes
 * en el tour con datos completos, sin pasar por el Magic Link de registro (es la acción de alta del
 * Centro de Control; el apartado rápido se eliminó el 2026-12-02). El cuerpo vive dentro de `DialogContent` para que Radix lo desmonte al cerrar y
 * cada apertura parta limpia.
 */
export function DirectEnrollmentModal({
  tourId,
  isOpen,
  onClose,
  freeSeatsCount,
}: DirectEnrollmentModalProps) {
  const { data: tour, isError, refetch, isRefetching } = useTourById(isOpen ? tourId : undefined);
  const [isBusy, setIsBusy] = useState(false);

  const handleOpenChange = (open: boolean): void => {
    if (!open && !isBusy) onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[min(90dvh,calc(100%-1.5rem))] w-[calc(100%-1.5rem)] max-w-[600px] flex-col gap-0 overflow-clip rounded-2xl border-slate-200 p-0 shadow-2xl sm:max-w-[600px]">
        <DialogTitle className="sr-only">Inscribir viajero</DialogTitle>
        <DialogDescription className="sr-only">
          Registra al titular y a sus acompañantes directamente en este tour.
        </DialogDescription>
        {tour ? (
          <DirectEnrollmentForm
            tourId={tourId}
            currency={tour.currency}
            unitPrice={Number(tour.price)}
            depositPerPerson={Number(tour.depositPerPerson)}
            boardingPoints={(tour.boardingPoints ?? []).map((point) => ({
              value: point.id ?? point.location,
              location: point.location,
              time: point.time,
            }))}
            freeSeatsCount={freeSeatsCount}
            onBusyChange={setIsBusy}
            onClose={onClose}
          />
        ) : (
          <>
            {isError ? (
              <div className="p-4 sm:p-6">
                <QueryErrorState
                  variant="compact"
                  resourceName="información del tour"
                  resourceArticle="la"
                  onRetry={() => refetch()}
                  isRetrying={isRefetching}
                />
              </div>
            ) : (
              <EnrollmentLoadingSkeleton />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Mientras llega el tour: replica las tres zonas del modal (encabezado, cuerpo y botones). */
function EnrollmentLoadingSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white p-4 pr-12 sm:p-5 sm:pr-12">
        <Skeleton className="h-6 w-2/5" />
        <Skeleton className="h-4 w-4/5" />
        <div className="space-y-1.5 sm:hidden">
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
        <Skeleton className="hidden h-9 w-full sm:block" />
      </div>
      <div className="min-h-0 flex-1 space-y-4 p-4 sm:p-6">
        <div className="flex flex-col gap-2 min-[400px]:flex-row">
          <Skeleton className="h-11 w-full flex-1" />
          <Skeleton className="h-11 w-full min-[400px]:w-24" />
        </div>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <span className="sr-only">Cargando el tour…</span>
      </div>
      <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Skeleton className="h-11 w-full sm:w-28" />
        <Skeleton className="h-11 w-full sm:w-32" />
      </div>
    </div>
  );
}

interface DirectEnrollmentFormProps {
  tourId: string;
  currency: "MXN" | "USD";
  unitPrice: number;
  depositPerPerson: number;
  boardingPoints: { value: string; location: string; time: string }[];
  freeSeatsCount: number;
  onBusyChange: (busy: boolean) => void;
  onClose: () => void;
}

function DirectEnrollmentForm({
  tourId,
  currency,
  unitPrice,
  depositPerPerson,
  boardingPoints,
  freeSeatsCount,
  onBusyChange,
  onClose,
}: DirectEnrollmentFormProps) {
  const hasBoardingPoints = boardingPoints.length > 0;
  const maxCompanions = getMaxCompanions(freeSeatsCount);
  // Con un solo punto de abordaje se deja elegido: se ahorra un clic.
  const onlyBoardingPoint = boardingPoints.length === 1 ? boardingPoints[0]!.value : "";
  const { data: agency } = useAgency();
  const defaultCountry = getStoredPhoneCountry(agency?.phone, agency?.phoneCountry);
  const { lookupTraveler } = useTravelerLookup();
  const { mutate, isPending } = useDirectEnrollment();

  const [step, setStep] = useState(STEP_TITULAR);
  const [result, setResult] = useState<DirectEnrollmentOutput | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [titularLookup, setTitularLookup] = useState<TitularLookupState>(INITIAL_TITULAR_LOOKUP);
  const [isLookingUp, setIsLookingUp] = useState(false);
  /** Último número buscado como titular: evita repetir la misma búsqueda. */
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);
  const [companionLookups, setCompanionLookups] = useState<
    Record<string, CompanionLookupStatus | undefined>
  >({});
  const reviewEnteredAt = useRef(0);

  const form = useForm<DirectEnrollmentFormInput>({
    resolver: zodResolver(buildDirectEnrollmentFormSchema({ hasBoardingPoints })),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      titular: {
        whatsapp: "",
        whatsappCountry: defaultCountry,
        fullName: "",
        birthDate: "",
        email: "",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactCountry: defaultCountry,
        boardingPoint: onlyBoardingPoint,
        isEnrolled: false,
      },
      companions: [],
    },
  });
  const { control, getValues, setValue, trigger, handleSubmit } = form;
  const { fields, append, remove, replace } = useFieldArray({ control, name: "companions" });

  const setBusy = (busy: boolean): void => {
    onBusyChange(busy);
  };

  // ---------------------------------------------------------------- Búsqueda del titular
  const searchTitular = async (): Promise<void> => {
    const phone = toE164(getValues("titular.whatsapp"), getValues("titular.whatsappCountry"));
    if (!phone || phone === searchedPhone) return;

    setIsLookingUp(true);
    setBusy(true);
    const traveler = await lookupTraveler(phone, tourId);
    setIsLookingUp(false);
    setBusy(false);
    setSearchedPhone(phone);

    if (!traveler) {
      setTitularLookup({ ...INITIAL_TITULAR_LOOKUP, status: "new" });
      setValue("titular.isEnrolled", false);
      return;
    }
    const emergency = parseStoredPhone(
      traveler.emergencyContactPhone,
      traveler.emergencyContactCountry,
      defaultCountry,
    );
    const hasEmergency = Boolean(traveler.emergencyContactName && emergency.nationalNumber);
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    setValue("titular.fullName", traveler.fullName, opts);
    if (traveler.birthDate) setValue("titular.birthDate", traveler.birthDate, opts);
    if (traveler.email) setValue("titular.email", traveler.email, opts);
    if (hasEmergency) {
      setValue("titular.emergencyContactName", traveler.emergencyContactName, opts);
      setValue("titular.emergencyContactPhone", emergency.nationalNumber, opts);
      setValue("titular.emergencyContactCountry", emergency.country, opts);
    }
    setValue("titular.isEnrolled", Boolean(traveler.isEnrolledInTour));
    setTitularLookup({
      status: "found",
      locked: {
        fullName: Boolean(traveler.fullName),
        birthDate: Boolean(traveler.birthDate),
        email: Boolean(traveler.email),
        emergency: hasEmergency,
      },
    });
    void trigger("titular.whatsapp");
    toast.success("Viajero encontrado", {
      description: "Datos autocompletados desde el historial.",
    });
  };

  const resetTitular = (): void => {
    setTitularLookup(INITIAL_TITULAR_LOOKUP);
    setSearchedPhone(null);
    setValue("titular.whatsapp", "");
    setValue("titular.fullName", "");
    setValue("titular.birthDate", "");
    setValue("titular.email", "");
    setValue("titular.emergencyContactName", "");
    setValue("titular.emergencyContactPhone", "");
    setValue("titular.isEnrolled", false);
  };

  // ------------------------------------------------------------------- Acompañantes
  const newCompanion = (): DirectEnrollmentCompanionFormInput => ({
    passengerType: PASSENGER_TYPE.ADULT,
    whatsapp: "",
    whatsappCountry: getValues("titular.whatsappCountry"),
    fullName: "",
    birthDate: "",
    email: "",
    inheritEmergencyContact: true,
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactCountry: getValues("titular.whatsappCountry"),
    inheritBoardingPoint: true,
    boardingPoint: onlyBoardingPoint,
    isEnrolled: false,
  });

  const addCompanion = (): void => {
    if (fields.length < maxCompanions) append(newCompanion());
  };

  const lookupCompanion = async (index: number): Promise<void> => {
    const companion = getValues(`companions.${index}`);
    const phone = toE164(companion.whatsapp, companion.whatsappCountry);
    const key = fields[index]?.id;
    if (!phone) {
      setValue(`companions.${index}.isEnrolled`, false);
      if (key) setCompanionLookups((all) => ({ ...all, [key]: undefined }));
      return;
    }
    if (key) setCompanionLookups((all) => ({ ...all, [key]: "loading" }));
    const traveler = await lookupTraveler(phone, tourId);
    // La persona pudo quitarse o cambiar de número mientras buscábamos.
    const current = getValues(`companions.${index}`);
    if (!current || toE164(current.whatsapp, current.whatsappCountry) !== phone) {
      if (key) setCompanionLookups((all) => ({ ...all, [key]: undefined }));
      return;
    }
    if (key) setCompanionLookups((all) => ({ ...all, [key]: traveler ? "found" : "new" }));

    setValue(`companions.${index}.isEnrolled`, Boolean(traveler?.isEnrolledInTour));
    if (traveler) {
      const opts = { shouldDirty: true, shouldValidate: true } as const;
      if (!current.fullName) setValue(`companions.${index}.fullName`, traveler.fullName, opts);
      if (!current.birthDate && traveler.birthDate) {
        setValue(`companions.${index}.birthDate`, traveler.birthDate, opts);
        // La edad guardada decide Adulto o Menor: evita el error de incoherencia con el tipo.
        const savedType = hasReachedAge(traveler.birthDate, 18)
          ? PASSENGER_TYPE.ADULT
          : PASSENGER_TYPE.CHILD;
        if (savedType !== current.passengerType) changePassengerType(index, savedType);
      }
      if (!current.email && traveler.email) {
        setValue(`companions.${index}.email`, traveler.email, opts);
      }
      // Si ya tiene contacto de emergencia guardado se muestra ese, en lugar de heredar el del titular.
      const emergency = parseStoredPhone(
        traveler.emergencyContactPhone,
        traveler.emergencyContactCountry,
        current.whatsappCountry,
      );
      if (
        traveler.emergencyContactName &&
        emergency.nationalNumber &&
        !current.emergencyContactName &&
        !current.emergencyContactPhone
      ) {
        setValue(`companions.${index}.inheritEmergencyContact`, false, opts);
        setValue(`companions.${index}.emergencyContactName`, traveler.emergencyContactName, opts);
        setValue(`companions.${index}.emergencyContactPhone`, emergency.nationalNumber, opts);
        setValue(`companions.${index}.emergencyContactCountry`, emergency.country, opts);
      }
      toast.success("Viajero encontrado", {
        description: "Datos autocompletados desde el historial.",
      });
    }
    void trigger(`companions.${index}.whatsapp`);
  };

  const changePassengerType = (index: number, type: PassengerType): void => {
    setValue(`companions.${index}.passengerType`, type, { shouldDirty: true });
    // Un menor no exige WhatsApp ni captura correo: se revalida para quitar los errores que dejó
    // el adulto (también el de un campo que perdió el foco justo al tocar «Menor»).
    if (type === PASSENGER_TYPE.CHILD) {
      void trigger([`companions.${index}.whatsapp`, `companions.${index}.email`]);
    }
    // Solo se revalida lo que ya tenía valor: no se marca en rojo un campo que aún no se llena.
    if (getValues(`companions.${index}.birthDate`)) void trigger(`companions.${index}.birthDate`);
    if (getValues(`companions.${index}.whatsapp`)) void trigger(`companions.${index}.whatsapp`);
  };

  // --------------------------------------------------------------------- Navegación
  const goNext = async (): Promise<void> => {
    if (step === STEP_TITULAR) {
      await searchTitular();
      const valid = await trigger(TITULAR_STEP_FIELDS);
      if (!valid) {
        scrollToFirstFormError();
        return;
      }
    }
    if (step === STEP_COMPANIONS) {
      const valid = await trigger("companions");
      if (!valid) {
        scrollToFirstFormError();
        return;
      }
      reviewEnteredAt.current = Date.now();
    }
    setStep((current) => Math.min(current + 1, STEP_REVIEW));
  };

  const stepOfFirstError = (errors: FieldErrors<DirectEnrollmentFormInput>): number => {
    if (Object.keys(errors.titular ?? {}).length > 0) return STEP_TITULAR;
    const companionErrors = Array.isArray(errors.companions) ? errors.companions : [];
    return companionErrors.some((item) => item) ? STEP_COMPANIONS : STEP_REVIEW;
  };

  const onInvalid = (errors: FieldErrors<DirectEnrollmentFormInput>): void => {
    setStep(stepOfFirstError(errors));
    requestAnimationFrame(() => scrollToFirstFormError());
  };

  const onValid = (values: DirectEnrollmentFormInput): void => {
    if (Date.now() - reviewEnteredAt.current < SUBMIT_GUARD_MS) return;
    setSubmitError(null);
    setBusy(true);
    mutate(buildDirectEnrollmentInput(values, { tourId, hasBoardingPoints }), {
      onSuccess: (response) => {
        setBusy(false);
        setResult(response);
        setStep(STEP_DONE);
      },
      onError: (error) => {
        setBusy(false);
        setSubmitError(describeDirectEnrollmentError(error));
      },
    });
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    // Enter dentro de un campo de otro paso avanza; solo en «Confirmar» se envía.
    if (step < STEP_REVIEW) {
      void goNext();
      return;
    }
    void handleSubmit(onValid, onInvalid)(event);
  };

  const isDisabled = isPending;
  const isBusyLookingUp = isLookingUp || Object.values(companionLookups).includes("loading");
  const companionKeys = fields.map((field) => field.id);

  return (
    <FormProvider {...form}>
      <div className="shrink-0 border-b border-slate-200 bg-white p-4 pr-12 sm:p-5 sm:pr-12">
        <h2 className="text-lg font-bold text-slate-900">Inscribir viajero</h2>
        <p className="text-sm text-slate-500">Registra al grupo con sus datos completos.</p>
        {/* Celular: indicador compacto; el Stepper completo no cabe a 360 px. */}
        <div className="mt-3 space-y-1.5 sm:hidden">
          <p className="text-xs font-semibold text-slate-600">
            Paso {step + 1} de {STEPS.length} · {STEPS[step]?.title}
          </p>
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
            className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            />
          </div>
        </div>
        <Stepper
          steps={STEPS}
          currentStep={step}
          completedSteps={new Set(STEPS.map((_, index) => index).filter((index) => index < step))}
          isStepClickable={(index) => step < STEP_DONE && index < step && !isDisabled}
          onStepClick={setStep}
          className="mt-4 hidden sm:block"
        />
      </div>

      <form
        onSubmit={handleFormSubmit}
        noValidate

        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          {step === STEP_TITULAR && (
            <EnrollmentTitularStep
              boardingPoints={boardingPoints}
              lookup={titularLookup}
              isLookingUp={isLookingUp}
              isDisabled={isDisabled}
              onSearch={() => void searchTitular()}
              onResetTitular={resetTitular}
            />
          )}
          {step === STEP_COMPANIONS && (
            <EnrollmentCompanionsStep
              boardingPoints={boardingPoints}
              companionLookups={companionLookups}
              companionKeys={companionKeys}
              maxCompanions={maxCompanions}
              isDisabled={isDisabled}
              onAddCompanion={addCompanion}
              onRemoveCompanion={remove}
              onSetSolo={() => replace([])}
              onLookupCompanion={(index) => void lookupCompanion(index)}
              onPassengerTypeChange={changePassengerType}
            />
          )}
          {step === STEP_REVIEW && (
            <EnrollmentReviewStep
              companionKeys={companionKeys}
              boardingPoints={boardingPoints}
              currency={currency}
              unitPrice={unitPrice}
              depositPerPerson={depositPerPerson}
              submitError={submitError}
            />
          )}
          {step === STEP_DONE && result && (
            <EnrollmentSuccessStep
              result={result}
              titularWhatsapp={toE164(
                getValues("titular.whatsapp"),
                getValues("titular.whatsappCountry"),
              )}
              onClose={onClose}
            />
          )}
        </div>

        {step < STEP_DONE && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
            {step === STEP_TITULAR ? (
              <Button
                key="cancel"
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isDisabled}
                className="h-11 w-full sm:w-auto"
              >
                Cancelar
              </Button>
            ) : (
              <Button
                key="back"
                type="button"
                variant="outline"
                onClick={() => setStep((current) => current - 1)}
                disabled={isDisabled}
                className="h-11 w-full sm:w-auto"
              >
                Anterior
              </Button>
            )}
            {step < STEP_REVIEW ? (
              <Button
                key="next"
                type="button"
                onClick={() => void goNext()}
                disabled={isDisabled || isBusyLookingUp}
                className="h-11 w-full bg-indigo-600 font-semibold text-white hover:bg-indigo-700 sm:w-auto"
              >
                {isLookingUp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Siguiente
              </Button>
            ) : (
              <Button
                key="confirm"
                type="submit"
                disabled={isDisabled}
                className="h-11 w-full bg-indigo-600 font-semibold text-white hover:bg-indigo-700 sm:w-auto"
              >
                {isDisabled && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar inscripción
              </Button>
            )}
          </div>
        )}
      </form>
    </FormProvider>
  );
}
