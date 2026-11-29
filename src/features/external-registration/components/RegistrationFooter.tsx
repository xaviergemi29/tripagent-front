"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/shared/utils/currency.util";
import { type Currency, DEFAULT_CURRENCY } from "@/shared/constants/domain.constants";

interface RegistrationFooterProps {
  totalAmount: number;
  /**
   * Anticipo del grupo (anticipo por persona × lugares apartados), el mismo que muestra
   * `TourSummaryCard`. Sin anticipo ($0 o `null`) la cifra principal es el total del viaje.
   */
  depositAmount?: number | null;
  currency?: Currency;
  travelersCount: number;
  isSubmitting?: boolean;
  disabled?: boolean;
  /**
   * Envío final ("Completar Registro"). Sin él (pasos intermedios del registro) la barra solo
   * muestra los importes y `stepLabel`: avanzar se hace con "Siguiente" dentro del paso.
   */
  onSubmit?: () => void;
  /** Progreso del registro ("Paso 2 de 4") cuando no hay botón de envío. */
  stepLabel?: string;
  /**
   * `true` (por defecto): barra fija abajo en todos los tamaños. `false`: en celular (< md) va al
   * final del contenido como tarjeta, para que el teclado de iOS no la suba sobre los campos; desde
   * `md` vuelve a ser fija. El contenedor debe reservar el espacio de la barra solo desde `md`.
   */
  stickyOnMobile?: boolean;
}

const FIXED_BAR_CLASS =
  "fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md sm:px-6";
const STATIC_ON_MOBILE_CLASS =
  "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:fixed md:inset-x-0 md:bottom-0 md:z-40 md:rounded-none md:border-x-0 md:border-b-0 md:bg-white/95 md:px-6 md:pt-3 md:pb-[max(0.5rem,env(safe-area-inset-bottom))] md:shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:backdrop-blur-md";

/**
 * Barra fija inferior del registro del Magic Link: el anticipo como cifra principal, el total y
 * el número de viajeros como contexto, y "Completar Registro" (rediseño del 2026-11-19).
 */
export function RegistrationFooter({
  totalAmount,
  depositAmount,
  currency = DEFAULT_CURRENCY,
  travelersCount,
  isSubmitting = false,
  disabled = false,
  onSubmit,
  stepLabel,
  stickyOnMobile = true,
}: RegistrationFooterProps) {
  const travelersLabel = travelersCount === 1 ? "1 viajero" : `${travelersCount} viajeros`;
  const hasDeposit = Boolean(depositAmount && depositAmount > 0);

  return (
    <div
      data-slot="registration-footer"
      className={stickyOnMobile ? FIXED_BAR_CLASS : STATIC_ON_MOBILE_CLASS}
    >
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        {/* Importes: el anticipo destaca; total y viajeros como contexto. */}
        <div className="flex min-w-0 flex-col">
          <span className="block text-xs font-bold tracking-wider text-slate-500 uppercase">
            {hasDeposit ? "Anticipo hoy" : "Total del viaje"}
          </span>
          <span className="mt-0.5 text-lg leading-tight font-extrabold tracking-tight text-slate-900 sm:text-xl">
            {formatCurrency(hasDeposit ? depositAmount : totalAmount, { currency })}
          </span>
          <span className="mt-0.5 block truncate text-sm leading-tight font-medium text-slate-500">
            {hasDeposit && <>Total: {formatCurrency(totalAmount, { currency })} </>}
            <span className="text-slate-400">({travelersLabel})</span>
          </span>
        </div>

        {/* CTA principal: solo en el último paso (revisión y aceptación). */}
        {onSubmit ? (
          <Button
            type="button"
            onClick={onSubmit}
            disabled={disabled || isSubmitting}
            className="h-12 shrink-0 gap-2 rounded-xl bg-indigo-600 px-5 text-base font-bold text-white shadow-md shadow-indigo-600/20 transition-all hover:bg-indigo-700 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Procesando...</span>
              </>
            ) : (
              <>
                <span>Completar Registro</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        ) : (
          stepLabel && (
            <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">
              {stepLabel}
            </span>
          )
        )}
      </div>
    </div>
  );
}
