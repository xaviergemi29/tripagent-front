"use client";

import Link from "next/link";
import { Landmark } from "lucide-react";
import { useAgency } from "@/features/settings/hooks/useAgency";
import { useSubscriptionAccess } from "@/features/settings/hooks/useSubscriptionAccess";

/**
 * Aviso de onboarding en `/tours` mientras la agencia no tenga ninguna cuenta bancaria (OBS-038,
 * decisión del PM, 2026-11-17): no interrumpe al entrar (no es un modal) y se distingue del aviso
 * ámbar de suscripción con la paleta índigo de marca. Desaparece en cuanto se agrega una cuenta
 * (Configuración → Agencia o el modal del formulario de tours). No se muestra mientras carga, si
 * falla la consulta ni con la cuenta en Modo Solo Lectura (no podría guardar la cuenta).
 */
export function AgencySetupBanner() {
  const { data: agency } = useAgency();
  const { isReadOnly } = useSubscriptionAccess();
  if (!agency || agency.bankAccounts.length > 0 || isReadOnly) return null;

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100/80 text-indigo-600">
          <Landmark className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-700">
          <span className="font-semibold text-indigo-950">Registra tu cuenta bancaria (CLABE)</span>{" "}
          y opcionalmente tu logotipo para que tus estados de cuenta y enlaces de pago salgan listos
          para cobrar.
        </p>
      </div>
      <Link
        href="/settings?tab=agency"
        className="inline-flex h-9 shrink-0 items-center justify-center self-stretch rounded-lg border border-indigo-200 bg-white px-3.5 text-xs font-semibold text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-100/60 sm:self-auto"
      >
        Configurar cuenta
      </Link>
    </div>
  );
}
