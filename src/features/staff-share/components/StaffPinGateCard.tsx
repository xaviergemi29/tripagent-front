"use client";

import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVerifyStaffPin } from "../hooks/useStaffShareAccess";

export const STAFF_PIN_ERROR_CODE = { MISMATCH: "STAFF_PIN_MISMATCH" } as const;

interface StaffPinGateCardProps {
  token: string;
  /** El acceso guardado dejó de servir (venció o la agencia actualizó el enlace o el PIN). */
  accessExpired?: boolean;
}

/** Mensaje en español de un error de `verify-pin`; nunca texto técnico. */
export const describeStaffPinError = (error: { status: number; code?: string }): string => {
  if (error.status === 401 && error.code === STAFF_PIN_ERROR_CODE.MISMATCH) {
    return "El PIN no es correcto. Revísalo con la agencia e inténtalo de nuevo.";
  }
  if (error.status === 429)
    return "Demasiados intentos. Espera unos minutos antes de volver a probar.";
  if (error.status === 404) {
    return "Este enlace ya no está disponible. Pide a la agencia un enlace actualizado.";
  }
  return "No pudimos verificar el PIN. Revisa tu conexión e inténtalo de nuevo.";
};

/** Puerta de `/s/[token]`: pide el PIN de 4 dígitos y guarda el acceso 48 h en este navegador. */
export function StaffPinGateCard({ token, accessExpired = false }: StaffPinGateCardProps) {
  const [pin, setPin] = useState("");
  const { mutate, isPending, error, reset } = useVerifyStaffPin(token);
  const isComplete = /^\d{4}$/.test(pin);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isComplete && !isPending) mutate({ pin });
      }}
      className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="space-y-1 text-center">
        <h2 className="text-xl font-bold text-slate-900">Ingresa el PIN de acceso</h2>
        <p className="text-sm text-slate-500">
          Solicita los 4 dígitos a la agencia para abrir la lista de abordaje y el croquis del
          vehículo.
        </p>
      </div>

      {accessExpired && !error && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          Tu acceso expiró o el enlace fue actualizado. Ingresa el PIN nuevamente.
        </p>
      )}

      <div className="space-y-1.5">
        <label htmlFor="staff-pin" className="sr-only">
          PIN de acceso de 4 dígitos
        </label>
        <Input
          id="staff-pin"
          value={pin}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="one-time-code"
          placeholder="••••"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "staff-pin-error" : undefined}
          onChange={(event) => {
            setPin(event.target.value.replace(/\D/g, "").slice(0, 4));
            if (error) reset();
          }}
          className="h-14 text-center font-mono text-2xl tracking-[0.5em]"
        />
        {error && (
          <p id="staff-pin-error" role="alert" className="text-sm font-medium text-red-600">
            {describeStaffPinError(error)}
          </p>
        )}
      </div>

      <Button
        type="submit"
        disabled={!isComplete || isPending}
        className="h-12 w-full bg-indigo-600 text-base text-white hover:bg-indigo-700"
      >
        {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
        Ver lista de abordaje →
      </Button>

      <p className="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        Tu acceso quedará guardado por 48 horas en este navegador. Si abres el enlace en otro
        celular o navegador, o si la agencia lo actualiza, deberás ingresarlo de nuevo.
      </p>
    </form>
  );
}
