"use client";

import { useRef, useState } from "react";
import { PASSENGER_ROLE, type PassengerRole } from "@/shared/constants/domain.constants";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  UserCheck,
} from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { toast } from "sonner";
import type { ApiError } from "@/lib/api-client";
import { copyToClipboard } from "@/shared/utils/clipboard";
import { buildMagicLinkUrl, buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import { PhoneField } from "@/components/shared/PhoneField";
import {
  getStoredPhoneCountry,
  isSamePhone,
  parseStoredPhone,
  requireE164,
  toE164,
} from "@/shared/utils/phone.util";
import { ADULT_AGE, hasReachedAge } from "@/shared/utils/tour-date.util";
import { findTourBoardingPoint } from "@/shared/utils/boarding-point.util";

import { useTourById } from "@/features/tours/hooks/useTours";
import { useTravelerLookup } from "@/features/travelers/hooks/useTravelers";
import type { TravelerOutput } from "@/features/travelers/schemas/traveler.schema";
import { useTransferPassenger } from "@/features/tour-dashboard/hooks/useTourDashboard";
import {
  buildTransferPassengerSchema,
  type TransferPassengerFormInput,
} from "@/features/tour-dashboard/schemas/transfer-passenger.schema";
import {
  describeTransferError,
  mapTransferIssues,
} from "@/features/tour-dashboard/utils/transfer-error.util";
import {
  EnrollmentBoardingSelect,
  formatBoardingPointOption,
  type EnrollmentBoardingPoint,
} from "./direct-enrollment/EnrollmentBoardingSelect";

interface TransferPassengerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  passengerId: string;
  role: PassengerRole;
  currentName: string;
  currentWhatsapp: string | null;
  /** Tour de la reserva: de él salen sus puntos de abordaje. */
  tourId: string;
  /** Punto guardado del lugar que se transfiere (id, ubicación o "ubicación (hora)"). */
  currentBoardingPoint?: string | null;
  /** Punto guardado del titular de la reserva (para el acompañante que hereda). */
  titularBoardingPoint?: string | null;
  /** Punto del titular en una línea ("Plaza Xalapa · 6:00 AM"), solo para mostrar. */
  titularBoardingPointLabel?: string | null;
}

/** Espera antes de buscar el WhatsApp en el directorio (ms). */
export const TRANSFER_LOOKUP_DEBOUNCE_MS = 400;

export const OTHER_PERSON_BUTTON = "Es otra persona (limpiar datos)";
export const CLEARED_NOTICE =
  "Datos borrados. Escribe otro número o, si es un menor sin celular propio, marca Menor y deja el WhatsApp vacío.";
const CLEARED_NOTICE_TITULAR = "Datos borrados. Escribe otro número.";

const EMPTY_TO_UNDEFINED = (value: string): string | undefined => value.trim() || undefined;
const FIELD_CLASS = "h-11 text-base sm:text-sm";

/** Menor de 18 hoy (CDMX) según su fecha de nacimiento; sin fecha, adulto. */
const isMinorByBirthDate = (birthDate: string | null | undefined): boolean =>
  birthDate ? !hasReachedAge(birthDate, ADULT_AGE) : false;

/**
 * Transfiere un lugar (titular o acompañante) a otra persona.
 * La API conserva asiento, precio y abonos. Si es el titular y cambia el WhatsApp, el saldo pasa
 * al nuevo titular y se regenera el Magic Link (el anterior deja de funcionar).
 * Se monta con `key` por lugar (`TravelerGroupDialogs`): cada apertura parte de cero.
 */
export function TransferPassengerModal(props: TransferPassengerModalProps) {
  const { open, onOpenChange, role, currentName, tourId } = props;
  const isTitular = role === PASSENGER_ROLE.TITULAR;
  const { data: tour, isError, refetch, isRefetching } = useTourById(open ? tourId : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-24px)] max-w-[calc(100vw-24px)] overflow-x-hidden overflow-y-auto rounded-2xl border-slate-200 p-0 shadow-2xl sm:max-w-[560px]">
        <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-emerald-500" />

        <div className="space-y-5 p-4 sm:p-6">
          <div className="flex items-start gap-3.5 pr-6">
            <div className="flex shrink-0 items-center justify-center rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-indigo-700 uppercase">
                {isTitular ? "Titular" : "Acompañante"}
              </span>
              <DialogTitle className="text-xl font-bold text-slate-900">
                {isTitular ? "Transferir titularidad" : "Transferir lugar"}
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-500">
                El lugar de <span className="font-semibold text-slate-800">{currentName}</span>{" "}
                pasará a otra persona. Se conservan el asiento y el precio acordado.
              </DialogDescription>
            </div>
          </div>

          {tour ? (
            <TransferPassengerForm
              {...props}
              boardingPoints={(tour.boardingPoints ?? []).map((point) => ({
                value: point.id ?? point.location,
                location: point.location,
                time: point.time,
              }))}
            />
          ) : isError ? (
            <QueryErrorState
              variant="compact"
              resourceName="información del tour"
              resourceArticle="la"
              onRetry={() => refetch()}
              isRetrying={isRefetching}
            />
          ) : (
            <div className="space-y-3" aria-busy="true" aria-label="Cargando formulario">
              <Skeleton className="h-11 w-full rounded-lg" />
              <Skeleton className="h-11 w-full rounded-lg" />
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Respuesta de la búsqueda para un número; `applied` = se precargaron sus datos. */
type LookupResult = { phone: string; traveler: TravelerOutput | null; applied: boolean };

function TransferPassengerForm({
  onOpenChange,
  bookingId,
  passengerId,
  role,
  currentWhatsapp,
  tourId,
  currentBoardingPoint,
  titularBoardingPoint,
  titularBoardingPointLabel,
  boardingPoints,
}: TransferPassengerModalProps & { boardingPoints: EnrollmentBoardingPoint[] }) {
  const isTitular = role === PASSENGER_ROLE.TITULAR;
  const hasBoardingPoints = boardingPoints.length > 0;
  const pointsWithId = boardingPoints.map((point) => ({ ...point, id: point.value }));
  const currentPointValue = findTourBoardingPoint(currentBoardingPoint, pointsWithId)?.value ?? "";
  const titularPoint = findTourBoardingPoint(titularBoardingPoint, pointsWithId);
  const titularPointLabel =
    titularBoardingPointLabel ?? (titularPoint ? formatBoardingPointOption(titularPoint) : null);

  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [newMagicLink, setNewMagicLink] = useState<{ url: string; whatsapp: string } | null>(null);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [showClearedNotice, setShowClearedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { mutate, isPending } = useTransferPassenger();
  const { lookupTraveler } = useTravelerLookup();
  // País inicial: el del WhatsApp actual del lugar (México si no tiene).
  const defaultCountry = getStoredPhoneCountry(currentWhatsapp);

  const { register, control, handleSubmit, setValue, setError, clearErrors, getValues, trigger } =
    useForm<TransferPassengerFormInput>({
      resolver: zodResolver(buildTransferPassengerSchema({ hasBoardingPoints })),
      mode: "onTouched",
      reValidateMode: "onChange",
      defaultValues: {
        role,
        isMinor: false,
        fullName: "",
        whatsapp: "",
        whatsappCountry: defaultCountry,
        email: "",
        inheritTitularBoardingPoint: !isTitular,
        boardingPointId: currentPointValue,
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactCountry: defaultCountry,
      },
    });

  const { errors, isValid } = useFormState({ control });
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lookupRequestRef = useRef(0);

  const isMinor = useWatch({ control, name: "isMinor" });
  const whatsapp = useWatch({ control, name: "whatsapp" });
  const whatsappCountry = useWatch({ control, name: "whatsappCountry" });
  const emergencyContactCountry = useWatch({ control, name: "emergencyContactCountry" });
  const inheritTitularBoardingPoint = useWatch({ control, name: "inheritTitularBoardingPoint" });

  const phoneE164 = toE164(whatsapp, whatsappCountry);
  // Mismo número del lugar: es una corrección de datos (no se busca: sería la misma persona).
  const keepsSameWhatsapp = Boolean(phoneE164) && isSamePhone(phoneE164, currentWhatsapp);
  const shouldLookup = Boolean(phoneE164) && !keepsSameWhatsapp;

  /** Carga los datos del viajero encontrado; `true` si escribió algo en el formulario. */
  function applyLookup(traveler: TravelerOutput | null): boolean {
    if (!traveler || traveler.isEnrolledInTour) return false;
    const minor = isMinorByBirthDate(traveler.birthDate);
    if (isTitular && minor) return false;

    const opts = { shouldDirty: true, shouldValidate: true } as const;
    if (!isTitular) {
      setValue("isMinor", minor, opts);
      if (minor) setValue("email", "", opts);
    }
    setValue("fullName", traveler.fullName, opts);
    if (!minor && traveler.email) setValue("email", traveler.email, opts);

    const emergencyName = traveler.emergencyContactName?.trim() ?? "";
    const emergencyPhone = traveler.emergencyContactPhone?.trim() ?? "";
    if (emergencyName || emergencyPhone) {
      const parsed = parseStoredPhone(
        emergencyPhone,
        traveler.emergencyContactCountry,
        defaultCountry,
      );
      setValue("emergencyContactName", emergencyName, opts);
      setValue("emergencyContactPhone", emergencyPhone ? parsed.nationalNumber : "", opts);
      setValue("emergencyContactCountry", parsed.country, opts);
      setIsEmergencyOpen(true);
    }
    return true;
  }

  /** Quita lo que se precargó de un viajero (al cambiar el número o al elegir «otra persona»). */
  function clearPersonData() {
    const opts = { shouldDirty: true } as const;
    setValue("fullName", "", opts);
    setValue("email", "", opts);
    setValue("isMinor", false, opts);
    setValue("emergencyContactName", "", opts);
    setValue("emergencyContactPhone", "", opts);
    setValue("emergencyContactCountry", defaultCountry, opts);
    clearErrors(["fullName", "email", "emergencyContactName", "emergencyContactPhone"]);
    setIsEmergencyOpen(false);
  }

  /** Cancela la búsqueda en espera o en vuelo (su respuesta se descarta). */
  function cancelPendingLookup() {
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    lookupTimerRef.current = null;
    lookupRequestRef.current += 1;
  }

  /**
   * Búsqueda en el directorio con espera, disparada al escribir el WhatsApp o cambiar su país. Una
   * respuesta que llega cuando el número ya cambió se descarta. Si el número deja de ser el del
   * viajero encontrado, se quitan sus datos precargados (no se envían a nombre de otra persona).
   */
  function scheduleLookup() {
    cancelPendingLookup();
    setSubmitError(null);
    const phone = toE164(getValues("whatsapp"), getValues("whatsappCountry"));
    if (lookup && lookup.phone !== phone) {
      if (lookup.applied) clearPersonData();
      setLookup(null);
    }
    if (phone) setShowClearedNotice(false);
    if (!phone || isSamePhone(phone, currentWhatsapp)) return;

    const requestId = lookupRequestRef.current;
    lookupTimerRef.current = setTimeout(async () => {
      const traveler = await lookupTraveler(phone, tourId);
      if (requestId !== lookupRequestRef.current) return;
      const applied = applyLookup(traveler);
      setLookup({ phone, traveler, applied });
    }, TRANSFER_LOOKUP_DEBOUNCE_MS);
  }

  const whatsappRegistration = register("whatsapp");
  const currentLookup = shouldLookup && lookup?.phone === phoneE164 ? lookup : null;
  const isSearching = shouldLookup && !currentLookup;
  const matchedTraveler = currentLookup?.traveler ?? null;
  const matchedIsMinor = isMinorByBirthDate(matchedTraveler?.birthDate);
  const blockReason = !matchedTraveler
    ? null
    : matchedTraveler.isEnrolledInTour
      ? ("enrolled" as const)
      : isTitular && matchedIsMinor
        ? ("minorHolder" as const)
        : null;
  const usesMatchedData = Boolean(matchedTraveler) && !blockReason;
  // Nombre y correo guardados no se cambian aquí: la API solo completa los vacíos (regla 3).
  const lockedName = usesMatchedData && Boolean(matchedTraveler?.fullName);
  // Sin correo guardado ("" o null) se puede completar aquí; con correo, queda fijo.
  const lockedEmail = usesMatchedData && Boolean(matchedTraveler?.email?.trim());
  // Con fecha de nacimiento guardada, el tipo de pasajero lo decide su edad (no se cambia a mano).
  const lockedPassengerType = usesMatchedData && Boolean(matchedTraveler?.birthDate);

  const clearMatchedPerson = () => {
    cancelPendingLookup();
    setValue("whatsapp", "", { shouldDirty: true });
    clearErrors("whatsapp");
    clearPersonData();
    setLookup(null);
    setShowClearedNotice(true);
  };

  const handleClose = () => onOpenChange(false);

  const onSubmit = (values: TransferPassengerFormInput) => {
    if (blockReason || isSearching) return;
    setSubmitError(null);
    // Teléfonos en E.164 con su país; un campo vacío no se envía (el schema ya los validó).
    const newWhatsapp = values.whatsapp.trim()
      ? requireE164(values.whatsapp, values.whatsappCountry)
      : undefined;
    const emergencyPhone = values.emergencyContactPhone.trim()
      ? requireE164(values.emergencyContactPhone, values.emergencyContactCountry)
      : undefined;
    const inherits = !isTitular && values.inheritTitularBoardingPoint;
    // Nunca junto con heredar, ni en un tour sin puntos (la API responde 400).
    const boardingPointId =
      hasBoardingPoints && !inherits && values.boardingPointId ? values.boardingPointId : undefined;

    mutate(
      {
        bookingId,
        data: {
          passengerId,
          role,
          fullName: values.fullName,
          whatsapp: newWhatsapp,
          whatsappCountry: newWhatsapp ? values.whatsappCountry : undefined,
          email: values.isMinor ? undefined : EMPTY_TO_UNDEFINED(values.email),
          isMinor: values.isMinor,
          inheritTitularBoardingPoint: inherits,
          ...(boardingPointId && { boardingPointId }),
          emergencyContactName: EMPTY_TO_UNDEFINED(values.emergencyContactName),
          emergencyContactPhone: emergencyPhone,
          emergencyContactCountry: emergencyPhone ? values.emergencyContactCountry : undefined,
        },
      },
      {
        onSuccess: (result) => {
          if (result.tokenRegenerated && result.magicToken) {
            setNewMagicLink({
              url: buildMagicLinkUrl(result.magicToken),
              whatsapp: newWhatsapp ?? values.whatsapp,
            });
            return;
          }
          handleClose();
        },
        onError: (error: ApiError) => {
          setSubmitError(describeTransferError(error));
          for (const { field, message } of mapTransferIssues(error)) {
            setError(field, { type: "server", message });
            if (field.startsWith("emergency")) setIsEmergencyOpen(true);
          }
        },
      },
    );
  };

  const handleCopyLink = async () => {
    if (!newMagicLink) return;
    const success = await copyToClipboard(newMagicLink.url);
    if (success) toast.success("Enlace copiado");
    else toast.error("Error al copiar");
  };

  const fieldError = (message?: string) =>
    message ? <p className="text-xs font-medium text-red-600">{message}</p> : null;

  if (newMagicLink) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-800">
          Titularidad transferida. Se generó un nuevo Magic Link y el anterior ya no funciona.
          Compártelo con el nuevo titular.
        </div>
        <div className="flex gap-2">
          <Input readOnly value={newMagicLink.url} className="h-11 font-mono text-xs" />
          <Button
            type="button"
            variant="outline"
            className="h-11 w-11 shrink-0"
            onClick={handleCopyLink}
            aria-label="Copiar enlace"
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" className="min-h-11" onClick={handleClose}>
            Cerrar
          </Button>
          <Button
            type="button"
            className="min-h-11 bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={() =>
              window.open(
                buildWhatsAppUrl(newMagicLink.whatsapp, {
                  message: `¡Hola! Ahora eres titular de la reserva. Consulta tu estado de cuenta y boletos aquí: ${newMagicLink.url}`,
                }),
                "_blank",
              )
            }
          >
            <WhatsAppIcon className="mr-2 h-4 w-4" />
            Enviar por WhatsApp
          </Button>
        </div>
      </div>
    );
  }

  const otherPersonButton = (
    <Button
      type="button"
      variant="outline"
      onClick={clearMatchedPerson}
      className="min-h-11 shrink-0 bg-white text-sm"
    >
      {OTHER_PERSON_BUTTON}
    </Button>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {isTitular && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>El saldo abonado y el enlace de acceso de la reserva pasarán a esta nueva persona.</p>
        </div>
      )}

      {/* 1. WhatsApp: primero, para buscar en el directorio */}
      <div className="space-y-1.5">
        <Label htmlFor="transfer-whatsapp" className="text-xs font-semibold text-slate-700">
          {isMinor ? "WhatsApp (opcional)" : "WhatsApp *"}
        </Label>
        <PhoneField
          id="transfer-whatsapp"
          registration={{
            ...whatsappRegistration,
            onChange: async (event) => {
              await whatsappRegistration.onChange(event);
              scheduleLookup();
            },
          }}
          country={whatsappCountry}
          onCountryChange={(country) => {
            setValue("whatsappCountry", country, { shouldDirty: true });
            void trigger("whatsapp");
            scheduleLookup();
          }}
          placeholder="2281458920"
          invalid={Boolean(errors.whatsapp)}
          inputClassName={FIELD_CLASS}
        />
        {fieldError(errors.whatsapp?.message)}

        <div aria-live="polite" className="space-y-2">
          {isSearching && (
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Buscando en tu directorio de viajeros...
            </p>
          )}
          {keepsSameWhatsapp && (
            <p className="text-xs text-slate-500">
              {isTitular
                ? "Es el mismo número actual: solo se actualizarán los datos y su enlace seguirá funcionando."
                : "Es el mismo número actual: solo se actualizarán sus datos."}
            </p>
          )}
          {!phoneE164 && !whatsapp && showClearedNotice && (
            <p className="text-xs font-medium text-slate-600">
              {isTitular ? CLEARED_NOTICE_TITULAR : CLEARED_NOTICE}
            </p>
          )}
          {!phoneE164 && !showClearedNotice && (
            <p className="text-xs text-slate-500">
              {isTitular
                ? "Si ya viajó con la agencia, cargaremos sus datos."
                : "Si ya viajó con la agencia, cargaremos sus datos. Si es menor sin celular, déjalo vacío."}
            </p>
          )}

          {matchedTraveler && blockReason === "enrolled" && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
            >
              <p>
                <span className="font-semibold">{matchedTraveler.fullName}</span> ya está registrado
                en este tour. Usa otro número o elige a otra persona.
              </p>
              {otherPersonButton}
            </div>
          )}
          {matchedTraveler && blockReason === "minorHolder" && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              Este número pertenece a un menor registrado ({matchedTraveler.fullName}). El titular
              de la reserva debe ser adulto.
            </div>
          )}
          {matchedTraveler && usesMatchedData && (
            <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex flex-wrap items-center gap-1.5">
                <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>
                  Datos cargados de{" "}
                  <span className="font-semibold">{matchedTraveler.fullName}</span>
                </span>
                {matchedIsMinor && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Menor registrado
                  </span>
                )}
              </p>
              {otherPersonButton}
            </div>
          )}
        </div>
      </div>

      {/* 2. Tipo de pasajero */}
      <div className="space-y-1.5">
        <Label id="transfer-passenger-type" className="text-xs font-semibold text-slate-700">
          Tipo de pasajero *
        </Label>
        <Controller
          control={control}
          name="isMinor"
          render={({ field }) => (
            <div
              role="group"
              aria-labelledby="transfer-passenger-type"
              className="grid grid-cols-2 gap-2.5"
            >
              {[
                { value: false, label: "Adulto" },
                { value: true, label: "Menor" },
              ].map((option) => {
                const isSelected = field.value === option.value;
                const isDisabled =
                  (isTitular && option.value) || (lockedPassengerType && !isSelected);
                return (
                  <button
                    key={option.label}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={isSelected}
                    onClick={() => {
                      field.onChange(option.value);
                      if (option.value) setValue("email", "", { shouldValidate: true });
                      void trigger("whatsapp");
                    }}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/50 text-indigo-700 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    } ${isDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        />
        {isTitular && (
          <p className="text-[11px] text-slate-500">
            El titular debe ser adulto: es el responsable financiero.
          </p>
        )}
        {lockedPassengerType && !isTitular && (
          <p className="text-[11px] text-slate-500">Según su fecha de nacimiento registrada.</p>
        )}
        {fieldError(errors.isMinor?.message)}
      </div>

      {/* 3. Datos personales */}
      <div className={`grid grid-cols-1 gap-3.5 ${isMinor ? "" : "sm:grid-cols-2"}`}>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="transfer-fullName" className="text-xs font-semibold text-slate-700">
            Nombre completo *
          </Label>
          <Input
            id="transfer-fullName"
            placeholder="Ej. Carlos Mendoza"
            readOnly={lockedName}
            aria-invalid={Boolean(errors.fullName)}
            className={`${FIELD_CLASS} ${lockedName ? "bg-slate-50 text-slate-600" : ""}`}
            {...register("fullName")}
          />
          {fieldError(errors.fullName?.message)}
        </div>

        {!isMinor && (
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="transfer-email" className="text-xs font-semibold text-slate-700">
              Correo electrónico <span className="font-normal text-slate-500">(opcional)</span>
            </Label>
            <Input
              id="transfer-email"
              type="email"
              placeholder="correo@ejemplo.com"
              readOnly={lockedEmail}
              aria-invalid={Boolean(errors.email)}
              className={`${FIELD_CLASS} ${lockedEmail ? "bg-slate-50 text-slate-600" : ""}`}
              {...register("email")}
            />
            {fieldError(errors.email?.message)}
          </div>
        )}
      </div>
      {(lockedName || lockedEmail) && (
        <p className="-mt-2 text-[11px] text-slate-500">
          Los datos guardados en el directorio no cambian desde aquí; para corregirlos usa «Editar
          viajero».
        </p>
      )}

      {/* 4. Punto de abordaje (solo si el tour tiene puntos) */}
      {hasBoardingPoints && !isTitular && (
        <div className="space-y-2">
          <Controller
            control={control}
            name="inheritTitularBoardingPoint"
            render={({ field }) => (
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm text-slate-700">
                <Checkbox
                  className="mt-0.5"
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                    void trigger("boardingPointId");
                  }}
                  onBlur={field.onBlur}
                />
                <span className="space-y-0.5">
                  <span className="block">Aborda en el mismo punto que el titular</span>
                  {titularPointLabel && (
                    <span className="block text-xs text-slate-500">
                      Punto del titular: {titularPointLabel}
                    </span>
                  )}
                </span>
              </label>
            )}
          />
          {!inheritTitularBoardingPoint && (
            <div className="space-y-1.5">
              <Label
                htmlFor="transfer-boardingPointId"
                className="text-xs font-semibold text-slate-700"
              >
                Punto de abordaje *
              </Label>
              <EnrollmentBoardingSelect
                id="transfer-boardingPointId"
                points={boardingPoints}
                disabled={false}
                invalid={Boolean(errors.boardingPointId)}
                {...register("boardingPointId")}
              />
              {fieldError(errors.boardingPointId?.message)}
            </div>
          )}
        </div>
      )}
      {hasBoardingPoints && isTitular && (
        <div className="space-y-1.5">
          <Label
            htmlFor="transfer-boardingPointId"
            className="text-xs font-semibold text-slate-700"
          >
            Punto de abordaje *
          </Label>
          <EnrollmentBoardingSelect
            id="transfer-boardingPointId"
            points={boardingPoints}
            disabled={false}
            invalid={Boolean(errors.boardingPointId)}
            {...register("boardingPointId")}
          />
          <p className="text-[11px] text-slate-500">
            Solo actualiza el punto de abordaje del titular.
          </p>
          {fieldError(errors.boardingPointId?.message)}
        </div>
      )}

      {/* 5. Contacto de emergencia (sin notas médicas: LFPDPPP, regla 25) */}
      <div className="rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setIsEmergencyOpen((prev) => !prev)}
          aria-expanded={isEmergencyOpen}
          className="flex min-h-11 w-full items-center justify-between px-3.5 py-3 text-sm font-semibold text-slate-700"
        >
          Contacto de emergencia (opcional)
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 text-slate-400 transition-transform ${isEmergencyOpen ? "rotate-180" : ""}`}
          />
        </button>
        {isEmergencyOpen && (
          <div className="space-y-3 border-t border-slate-100 p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="transfer-emergencycontactname"
                  className="text-xs font-semibold text-slate-700"
                >
                  Nombre del contacto
                </Label>
                <Input
                  id="transfer-emergencycontactname"
                  className={FIELD_CLASS}
                  {...register("emergencyContactName")}
                />
                {fieldError(errors.emergencyContactName?.message)}
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="transfer-emergencycontactphone"
                  className="text-xs font-semibold text-slate-700"
                >
                  Teléfono de emergencia
                </Label>
                <PhoneField
                  id="transfer-emergencycontactphone"
                  registration={register("emergencyContactPhone")}
                  country={emergencyContactCountry}
                  onCountryChange={(country) => {
                    setValue("emergencyContactCountry", country, { shouldDirty: true });
                    void trigger("emergencyContactPhone");
                  }}
                  aria-label="Teléfono de emergencia"
                  invalid={Boolean(errors.emergencyContactPhone)}
                  inputClassName={FIELD_CLASS}
                />
                {fieldError(errors.emergencyContactPhone?.message)}
              </div>
            </div>
          </div>
        )}
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{submitError}</p>
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          onClick={handleClose}
          disabled={isPending}
          className="min-h-11 w-full sm:w-auto"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isValid || isPending || isSearching || Boolean(blockReason)}
          className="min-h-11 w-full rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700 sm:w-auto"
        >
          {isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Check className="mr-2 h-4 w-4" />
          )}
          Confirmar transferencia
        </Button>
      </div>
    </form>
  );
}
