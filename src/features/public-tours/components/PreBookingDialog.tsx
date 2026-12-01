"use client";

import { useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CalendarX2,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  Minus,
  Plus,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ADULT_DECLARATION_LABEL,
  createPreBookingFormSchema,
  type PreBookingFormInput,
} from "../pre-booking.schema";
import { usePreBooking } from "../hooks/usePreBooking";
import { PhoneField } from "@/components/shared/PhoneField";
import { SimplifiedPrivacyNotice } from "@/components/shared/SimplifiedPrivacyNotice";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { DEFAULT_PHONE_COUNTRY, toE164, type PhoneCountry } from "@/shared/utils/phone.util";
import { buildWhatsAppUrl, toPhoneDigits } from "@/shared/utils/share-links.util";
import { buildBrochureWhatsAppUrl } from "../utils/brochure-whatsapp.util";
import { CONFLICT_CODE } from "@/shared/constants/domain.constants";
import type { ApiError } from "@/lib/api-client";

interface PreBookingDialogProps {
  tourId: string;
  tourTitle: string;
  /** Salida `YYYY-MM-DD` (mensaje de WhatsApp de los avisos). */
  tourDepartureDate: string;
  availableSeats: number;
  /** Teléfono de la agencia para el WhatsApp de los avisos (sin teléfono no se ofrece el botón). */
  agencyPhone?: string | null;
  /** Agencia responsable de los datos (aviso de privacidad simplificado, LFPDPPP arts. 15-16). */
  agencyName?: string;
  agencyAddress?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** País inicial del WhatsApp: el del teléfono de la agencia (México si no tiene). */
  defaultPhoneCountry?: PhoneCountry;
}

/**
 * Resultado que reemplaza al formulario: solicitud enviada, lugares agotados mientras el cliente
 * llenaba sus datos, o tour que ya no recibe solicitudes en línea (ya salió, la agencia pausó las
 * reservas o el tour dejó de publicarse).
 */
type DialogOutcome = "SUBMITTED" | "SOLD_OUT" | "CLOSED";

export function PreBookingDialog({
  tourId,
  tourTitle,
  tourDepartureDate,
  availableSeats,
  agencyPhone = null,
  agencyName = "La agencia",
  agencyAddress = null,
  open,
  onOpenChange,
  defaultPhoneCountry = DEFAULT_PHONE_COUNTRY,
}: PreBookingDialogProps) {
  const emptyForm: PreBookingFormInput = {
    fullName: "",
    whatsapp: "",
    whatsappCountry: defaultPhoneCountry,
    numberPassengers: 1,
    adultDeclarationAccepted: false,
  };
  const [outcome, setOutcome] = useState<DialogOutcome | null>(null);
  // Lugares que la API reportó al rechazar por cupo: el folleto de fondo se refresca, pero el tope
  // del formulario baja de inmediato, sin esperar la nueva página.
  const [reportedSeats, setReportedSeats] = useState<number | null>(null);
  const seatsLeft = Math.min(availableSeats, reportedSeats ?? availableSeats);
  const { mutate, isPending, error, reset: resetMutation } = usePreBooking();

  const {
    register,
    handleSubmit,
    setValue,
    trigger,
    control,
    reset,
    formState: { errors, isValid, isSubmitting },
  } = useForm<PreBookingFormInput>({
    resolver: zodResolver(createPreBookingFormSchema(seatsLeft)),
    // Validación progresiva (OBS-040): sin rojo antes de tocar cada campo; el botón sigue
    // deshabilitado mientras el formulario no sea válido (RB-PUB-004).
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: emptyForm,
  });

  const numberPassengers = useWatch({ control, name: "numberPassengers" });
  const whatsappCountry = useWatch({ control, name: "whatsappCountry" });

  // Errores que se explican junto a su campo; cualquier otro (429, red, 500) va en el aviso general.
  const isAlreadyBooked = error?.code === CONFLICT_CODE.ALREADY_BOOKED;
  const isSeatsAdjusted = error?.code === CONFLICT_CODE.CAPACITY_EXCEEDED;
  const generalError = error && !isAlreadyBooked && !isSeatsAdjusted ? error : null;

  const agencyWhatsAppUrl = (message: string) =>
    toPhoneDigits(agencyPhone) ? buildWhatsAppUrl(agencyPhone, { message }) : null;

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!nextOpen) {
      // Al cerrar se limpia todo para que una nueva apertura empiece de cero.
      setOutcome(null);
      setReportedSeats(null);
      resetMutation();
      reset(emptyForm);
    }
    onOpenChange(nextOpen);
  };

  const handleConflict = (apiError: ApiError): void => {
    if (apiError.status === 404 || apiError.code === CONFLICT_CODE.BOOKINGS_CLOSED) {
      setOutcome("CLOSED");
      return;
    }
    if (apiError.code === CONFLICT_CODE.CAPACITY_EXCEEDED) {
      const remaining = Math.max(0, apiError.availableSeats ?? 0);
      if (remaining === 0) {
        setOutcome("SOLD_OUT");
        return;
      }
      // Aún hay lugares, pero menos de los pedidos: se ajusta la solicitud y el cliente decide si
      // la envía de nuevo. Nombre y WhatsApp se conservan.
      setReportedSeats(remaining);
      setValue("numberPassengers", remaining, { shouldValidate: true });
    }
  };

  const onSubmit = (values: PreBookingFormInput): void => {
    // La API recibe el número completo en E.164 con su país.
    const whatsapp = toE164(values.whatsapp, values.whatsappCountry) ?? values.whatsapp;
    mutate(
      { ...values, whatsapp, tourId },
      { onSuccess: () => setOutcome("SUBMITTED"), onError: handleConflict },
    );
  };

  const changeSeats = (delta: number): void => {
    const next = Math.min(Math.max(1, (Number(numberPassengers) || 1) + delta), seatsLeft);
    setValue("numberPassengers", next, { shouldValidate: true });
  };

  // Al corregir el WhatsApp desaparece el aviso de "ya tiene una solicitud".
  const whatsappRegistration = register("whatsapp", {
    onChange: () => {
      if (isAlreadyBooked) resetMutation();
    },
  });

  const renderContent = () => {
    if (outcome === "SUBMITTED") {
      return (
        <OutcomeView
          tone="success"
          title="¡Solicitud enviada!"
          description="Nuestro equipo confirmará tus lugares por WhatsApp en breve."
          primary={
            <Button
              type="button"
              autoFocus
              onClick={() => handleOpenChange(false)}
              className="h-12 w-full rounded-2xl bg-indigo-700 text-base font-bold hover:bg-indigo-800"
            >
              Entendido
            </Button>
          }
        />
      );
    }

    if (outcome === "SOLD_OUT" || outcome === "CLOSED") {
      const isSoldOut = outcome === "SOLD_OUT";
      // Mismo mensaje que el WhatsApp del folleto: lista de espera (agotado) o pedir información
      // para reservar (ya no recibe solicitudes en línea).
      const whatsappUrl = buildBrochureWhatsAppUrl({
        agencyPhone,
        tourTitle,
        departureDate: tourDepartureDate,
        state: isSoldOut ? "SOLD_OUT" : "PAUSED",
      });
      return (
        <OutcomeView
          tone="neutral"
          title={isSoldOut ? "Se agotaron los lugares" : "Ya no recibimos solicitudes en línea"}
          description={
            isSoldOut
              ? "Mientras llenabas tus datos se apartaron los últimos lugares de este viaje. No se registró tu solicitud."
              : "Este viaje ya no acepta solicitudes desde el folleto. No se registró tu solicitud."
          }
          hint={
            whatsappUrl
              ? isSoldOut
                ? "Escríbenos: si se libera un lugar, te avisamos."
                : "Escríbenos y te ayudamos a apartar tu lugar."
              : undefined
          }
          primary={
            whatsappUrl ? (
              <Button
                asChild
                className="h-12 w-full rounded-2xl bg-[#008069] text-base font-bold text-white hover:bg-[#006e5a]"
              >
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" autoFocus>
                  <WhatsAppIcon className="h-5 w-5" />
                  {isSoldOut ? "Pedir que me avisen" : "Escribir por WhatsApp"}
                </a>
              </Button>
            ) : null
          }
          secondary={
            <Button
              type="button"
              variant={whatsappUrl ? "ghost" : "default"}
              autoFocus={!whatsappUrl}
              onClick={() => handleOpenChange(false)}
              className="h-11 w-full rounded-2xl text-sm font-semibold"
            >
              Volver al folleto
            </Button>
          }
        />
      );
    }

    return (
      // Tres bloques: encabezado y pie fijos, y el cuerpo con scroll propio (en celular el modal es
      // una hoja inferior con altura máxima: nada queda bajo la barra de estado ni la de Safari).
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
        {/* pr-14: los nombres largos de tour no chocan con la ✕ de cierre. */}
        <DialogHeader className="shrink-0 gap-0 border-b border-slate-100 px-5 pt-5 pr-14 pb-3 text-left sm:px-6 sm:pt-6 sm:pb-4">
          <DialogTitle className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
            Iniciar Reserva
          </DialogTitle>
          <DialogDescription asChild>
            <div>
              {/* Una sola línea: el título completo queda en el folleto y en `title`. */}
              <p
                title={tourTitle}
                className="mt-0.5 truncate text-sm leading-snug font-semibold text-indigo-600"
              >
                {tourTitle}
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          <p className="text-sm text-slate-500">Te contactamos por WhatsApp para confirmar.</p>

          <div className="space-y-1.5">
            <Label htmlFor="pre-booking-name" className="text-sm font-medium text-slate-700">
              Nombre completo
            </Label>
            <Input
              id="pre-booking-name"
              autoComplete="name"
              autoCapitalize="words"
              placeholder="Tu nombre y apellido (ej. Mariana Ruiz)"
              disabled={isPending}
              aria-invalid={!!errors.fullName}
              className="h-12 rounded-xl text-base"
              {...register("fullName")}
            />
            {errors.fullName && <FieldError message={errors.fullName.message} />}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pre-booking-whatsapp" className="text-sm font-medium text-slate-700">
              WhatsApp
            </Label>
            <PhoneField
              autoComplete="tel-national"
              id="pre-booking-whatsapp"
              registration={whatsappRegistration}
              country={whatsappCountry}
              onCountryChange={(country) => {
                setValue("whatsappCountry", country, { shouldDirty: true });
                void trigger("whatsapp");
              }}
              // Los "10 dígitos" solo aplican a México; con otro país, un texto neutro (regla 21).
              placeholder={whatsappCountry === "MX" ? "10 dígitos (ej. 228 123 4567)" : "Tu número"}
              disabled={isPending}
              invalid={!!errors.whatsapp || isAlreadyBooked}
              inputClassName="h-12 rounded-xl text-base"
            />
            {errors.whatsapp ? (
              <FieldError message={errors.whatsapp.message} />
            ) : (
              isAlreadyBooked && (
                <AlreadyBookedNotice
                  whatsappUrl={agencyWhatsAppUrl(
                    `¡Hola! Ya envié una solicitud para *${tourTitle}* desde el folleto. ¿Me ayudan con mis lugares?`,
                  )}
                />
              )
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pre-booking-seats" className="text-sm font-medium text-slate-700">
              Cantidad de lugares
            </Label>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Quitar un lugar"
                disabled={isPending || numberPassengers <= 1}
                onClick={() => changeSeats(-1)}
                className="h-12 w-12 rounded-xl"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <Input
                id="pre-booking-seats"
                type="number"
                inputMode="numeric"
                min={1}
                max={seatsLeft}
                disabled={isPending}
                aria-invalid={!!errors.numberPassengers}
                className="h-12 flex-1 rounded-xl text-center text-lg font-bold"
                {...register("numberPassengers", { valueAsNumber: true })}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Agregar un lugar"
                disabled={isPending || numberPassengers >= seatsLeft}
                onClick={() => changeSeats(1)}
                className="h-12 w-12 rounded-xl"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {isSeatsAdjusted ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Mientras llenabas tus datos se apartaron algunos lugares.{" "}
                  <strong>
                    {seatsLeft === 1 ? "Queda 1 lugar" : `Quedan ${seatsLeft} lugares`}
                  </strong>
                  : ajustamos tu solicitud. Revísala y envíala de nuevo.
                </span>
              </div>
            ) : errors.numberPassengers ? (
              <FieldError message={errors.numberPassengers.message} />
            ) : (
              <p
                className={`text-xs font-medium ${seatsLeft === 1 ? "text-amber-600" : "text-slate-500"}`}
              >
                {seatsLeft === 1
                  ? "• Queda 1 lugar disponible"
                  : `• Quedan ${seatsLeft} lugares disponibles`}
              </p>
            )}
          </div>

          {/* Titular responsable y mayor de edad: un menor puede viajar, pero no apartar a su nombre. */}
          <Controller
            name="adultDeclarationAccepted"
            control={control}
            render={({ field, fieldState }) => (
              <div className="space-y-1.5">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <Checkbox
                    id="pre-booking-adult-declaration"
                    checked={field.value === true}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    onBlur={field.onBlur}
                    disabled={isPending}
                    aria-invalid={!!fieldState.error}
                    className="mt-0.5"
                  />
                  <Label
                    htmlFor="pre-booking-adult-declaration"
                    className="text-sm leading-snug font-normal text-slate-700"
                  >
                    {ADULT_DECLARATION_LABEL}
                  </Label>
                </div>
                {fieldState.error && <FieldError message={fieldState.error.message} />}
              </div>
            )}
          />

          {generalError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{generalError.message}</span>
            </div>
          )}

          {/* Aviso simplificado compacto: responsable, finalidad y enlace a la vista; el texto
              legal completo en un desplegable (LFPDPPP arts. 15-16). */}
          <SimplifiedPrivacyNotice
            responsibleName={agencyName}
            responsibleAddress={agencyAddress}
            dataCollected="tu nombre y tu WhatsApp"
            purpose="dar seguimiento a tu solicitud de reserva y la gestión logística de este viaje"
            viaTripAgent
            rightsContact="contacta a la agencia por WhatsApp"
            fullNoticeHref="/privacidad#viajeros"
            variant="compact"
          />
        </div>

        {/* Pie fijo: el botón siempre a la vista, por encima de la barra inferior de Safari. */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4">
          {/* Deshabilitado hasta que nombre, WhatsApp y lugares sean válidos (mismo schema Zod). */}
          <Button
            type="submit"
            disabled={isPending || isSubmitting || !isValid}
            className="h-auto w-full rounded-2xl bg-indigo-600 px-4 py-3.5 text-base font-semibold text-white shadow-md transition-all hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Enviando…
              </>
            ) : (
              <>
                Enviar solicitud <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
          <p className="flex items-center justify-center gap-1.5 pt-2 text-[11px] font-medium text-slate-400">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Enlace seguro • Con tecnología TripAgent MX
          </p>
        </div>
      </form>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* Celular (< sm): hoja inferior pegada abajo, ≤ 92dvh. Desde sm: modal centrado, ≤ 85vh. */}
      <DialogContent className="top-auto bottom-0 flex max-h-[92dvh] max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-t-3xl rounded-b-none p-0 sm:top-1/2 sm:bottom-auto sm:max-h-[85vh] sm:max-w-md sm:-translate-y-1/2 sm:rounded-3xl">
        {renderContent()}
      </DialogContent>
    </Dialog>
  );
}

/** Pantalla de resultado: ícono, título, explicación y acciones (reemplaza al formulario). */
function OutcomeView({
  tone,
  title,
  description,
  hint,
  primary,
  secondary,
}: {
  tone: "success" | "neutral";
  title: string;
  description: string;
  hint?: string;
  primary?: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-col items-center gap-4 overflow-y-auto overscroll-contain px-6 pt-10 pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
      <div
        className={
          tone === "success"
            ? "flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100"
            : "flex h-16 w-16 items-center justify-center rounded-full bg-amber-100"
        }
      >
        {tone === "success" ? (
          <CheckCircle2 className="h-9 w-9 text-emerald-600" />
        ) : (
          <CalendarX2 className="h-8 w-8 text-amber-700" />
        )}
      </div>
      <DialogHeader className="items-center gap-2">
        <DialogTitle className="text-2xl font-black text-slate-900">{title}</DialogTitle>
        <DialogDescription className="text-base leading-relaxed text-slate-600">
          {description}
        </DialogDescription>
      </DialogHeader>
      {hint && <p className="text-sm font-medium text-slate-700">{hint}</p>}
      {(primary || secondary) && (
        <div className="mt-2 flex w-full flex-col gap-2">
          {primary}
          {secondary}
        </div>
      )}
    </div>
  );
}

/** El WhatsApp ya tiene una solicitud en este viaje: no se duplica, se canaliza a la agencia. */
function AlreadyBookedNotice({ whatsappUrl }: { whatsappUrl: string | null }) {
  return (
    <div
      role="alert"
      className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
    >
      <p className="flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Este WhatsApp ya tiene una solicitud para este viaje. La agencia te contactará para
          confirmarla; si necesitas más lugares, escríbele.
        </span>
      </p>
      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-6 inline-flex items-center gap-1.5 font-semibold text-[#008069] underline-offset-2 hover:underline"
        >
          <WhatsAppIcon className="h-4 w-4" />
          Escribir a la agencia
        </a>
      )}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return (
    <p className="flex items-center gap-1 text-xs font-medium text-red-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      {message}
    </p>
  );
}
