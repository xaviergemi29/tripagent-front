"use client";

import { useState } from "react";
import { useForm, useFormState, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, History, IdCard, Loader2, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PhoneField } from "@/components/shared/PhoneField";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { isApiError } from "@/lib/api-error";
import { HOLDER_ERROR_CODE } from "@/shared/constants/domain.constants";
import {
  getStoredPhoneCountry,
  isPhoneCountry,
  toE164,
  type PhoneCountry,
} from "@/shared/utils/phone.util";
import { buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import { FormFieldError } from "./FormFieldError";
import { useVerifyHolder } from "../hooks/useVerifyHolder";
import {
  holderVerificationFormSchema,
  type HolderVerificationFormInput,
  type HolderVerificationOutput,
} from "../schemas/holder-verification.schema";

interface HolderVerificationCardProps {
  token: string;
  /** Nombre del titular enmascarado por la API ("Ma*** Ro*******"); "" si no hay titular activo. */
  maskedName: string;
  agencyName: string;
  /** WhatsApp de la agencia (`meta.agency.phone`): sin él no se ofrece la ayuda por WhatsApp. */
  agencyPhone?: string | null;
  /** País del teléfono de la agencia (`meta.agency.phoneCountry`): país inicial del campo. */
  agencyPhoneCountry?: string | null;
  tourTitle: string;
  onVerified: (session: HolderVerificationOutput) => void;
}

const GENERIC_VERIFICATION_ERROR =
  "No pudimos verificar tu número en este momento. Inténtalo de nuevo en unos minutos.";

/** Mensaje bajo el campo para cada respuesta de `verify-holder` (sin revelar el número correcto). */
function describeVerificationError(error: unknown): string {
  if (!isApiError(error)) return GENERIC_VERIFICATION_ERROR;
  // "No coincide…", "Demasiados intentos…" y "Ya fue registrada…" vienen redactados por la API.
  if (
    error.code === HOLDER_ERROR_CODE.HOLDER_MISMATCH ||
    error.code === HOLDER_ERROR_CODE.REGISTRATION_CLOSED ||
    error.status === 429
  ) {
    return error.message;
  }
  if (error.status === 400) {
    return "Revisa el número: no parece un WhatsApp válido para el país elegido.";
  }
  return GENERIC_VERIFICATION_ERROR;
}

/**
 * Paso 1 del registro del Magic Link: el titular confirma su WhatsApp antes de ver o capturar datos
 * personales. Tarjeta en la página (nunca un diálogo) con un solo campo grande y un solo botón.
 * El nombre real del titular solo aparece después de que la API confirma el número.
 */
export function HolderVerificationCard({
  token,
  maskedName,
  agencyName,
  agencyPhone,
  agencyPhoneCountry,
  tourTitle,
  onVerified,
}: HolderVerificationCardProps) {
  const router = useRouter();
  const { mutateAsync: verifyHolder, isPending } = useVerifyHolder(token);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<HolderVerificationFormInput>({
    resolver: zodResolver(holderVerificationFormSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: {
      whatsappPhone: "",
      whatsappCountry: isPhoneCountry(agencyPhoneCountry)
        ? agencyPhoneCountry
        : getStoredPhoneCountry(agencyPhone),
    },
  });
  const { errors } = useFormState({ control: form.control });
  const country = useWatch({ control: form.control, name: "whatsappCountry" });

  const phoneField = form.register("whatsappPhone");
  const phoneRegistration: typeof phoneField = {
    ...phoneField,
    onChange: async (event) => {
      // El aviso de la API ("no coincide") se refiere al número anterior: se quita al corregirlo.
      setServerError(null);
      return phoneField.onChange(event);
    },
  };

  const handleCountryChange = (next: PhoneCountry): void => {
    setServerError(null);
    form.setValue("whatsappCountry", next, { shouldValidate: form.formState.isSubmitted });
  };

  const onSubmit = async (data: HolderVerificationFormInput): Promise<void> => {
    const whatsappPhone = toE164(data.whatsappPhone, data.whatsappCountry);
    if (!whatsappPhone) return;
    setServerError(null);
    try {
      const session = await verifyHolder({ whatsappPhone, whatsappCountry: data.whatsappCountry });
      const firstName = session.prefillData.fullName?.trim().split(/\s+/)[0];
      toast.success(firstName ? `¡Hola, ${firstName}! Número confirmado` : "Número confirmado", {
        description: "Ya puedes registrar a tu grupo.",
      });
      onVerified(session);
    } catch (error) {
      setServerError(describeVerificationError(error));
      // La reserva ya se registró o el enlace dejó de existir: se recarga la vista que corresponde.
      if (
        isApiError(error) &&
        (error.code === HOLDER_ERROR_CODE.REGISTRATION_CLOSED || error.status === 404)
      ) {
        router.refresh();
      }
    }
  };

  const fieldError = errors.whatsappPhone?.message ?? serverError;
  const helpUrl = agencyPhone
    ? buildWhatsAppUrl(agencyPhone, {
        message: `Hola, no puedo entrar al registro de mi reservación para "${tourTitle}" (¿cambié de número?). ¿Me ayudan?`,
      })
    : null;

  return (
    <section
      aria-labelledby="holder-verification-title"
      className="relative space-y-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-md sm:p-6"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-indigo-700 via-indigo-500 to-emerald-500"
      />

      <div className="flex items-start gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 shadow-xs">
          <IdCard className="h-7 w-7" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold tracking-wider text-indigo-700 uppercase">
            Paso 1 de 2
          </span>
          <h2
            id="holder-verification-title"
            className="text-xl leading-snug font-bold text-slate-900"
          >
            ¿Quién es el titular de esta reserva?
          </h2>
        </div>
      </div>

      <div className="space-y-1 rounded-2xl bg-slate-50 p-3.5">
        {maskedName && (
          <p className="text-base text-slate-800">
            Reservación a nombre de <strong className="font-bold">{maskedName}</strong>
          </p>
        )}
        <p className="text-base text-slate-600">
          Confirma tu número de WhatsApp para registrar a tus viajeros. Así protegemos los datos de
          tu viaje.
        </p>
      </div>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-3"
        suppressHydrationWarning
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="holder-whatsapp" className="text-base font-bold text-slate-900">
              Tu número de WhatsApp
            </label>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Privado
            </span>
          </div>
          <PhoneField
            id="holder-whatsapp"
            registration={phoneRegistration}
            country={country}
            onCountryChange={handleCountryChange}
            autoComplete="tel"
            placeholder="Ej. 228 123 4567"
            invalid={Boolean(fieldError)}
            disabled={isPending}
            inputClassName="h-12 text-base tracking-wide"
          />
          <p className="text-sm text-slate-500">
            Ingresa el número con el que apartaste tus lugares.
          </p>
          {fieldError && <FormFieldError className="text-sm">{fieldError}</FormFieldError>}
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="h-12 w-full gap-2 rounded-xl bg-indigo-600 text-base font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700"
        >
          {isPending ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Verificando...
            </>
          ) : (
            <>
              Continuar al registro <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      <div className="flex items-start gap-2.5 rounded-2xl bg-slate-100/80 p-3.5">
        <History className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
        <p className="text-sm leading-snug text-slate-600">
          <strong className="font-bold text-slate-800">Sesión recordada por 24 horas:</strong> si
          sales a WhatsApp a preguntar la fecha de nacimiento de tu acompañante, podrás volver sin
          teclear tu número otra vez.
        </p>
      </div>

      {helpUrl && (
        <a
          href={helpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-center text-sm font-bold text-slate-800 transition-colors hover:bg-emerald-100"
        >
          <WhatsAppIcon className="h-5 w-5 shrink-0 text-emerald-600" />
          ¿No puedes entrar o cambiaste de número? Pide ayuda a {agencyName}
        </a>
      )}
    </section>
  );
}
