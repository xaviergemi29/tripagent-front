import { BadgeCheck, CheckCircle2, CreditCard, Landmark, Lock } from "lucide-react";
import { SUBSCRIPTION_STATUS } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import type { SubscriptionOutput } from "../../schemas/subscription.schema";
import { getAvailablePaymentChannels } from "../../utils/subscription.util";

/** Lo que de verdad incluye el plan (funcionalidades reales del producto), título + descripción corta. */
const PRO_BENEFITS = [
  {
    title: "Tours ilimitados y enlace para viajeros",
    description: "Tus clientes registran a sus acompañantes y ven su saldo sin descargar apps.",
  },
  {
    title: "Croquis del autobús y pase de lista",
    description: "Asigna asientos sin sobreventa y marca quién ya abordó directo desde el mapa.",
  },
  {
    title: "Hospedaje y rooming list",
    description:
      "Organiza habitaciones por tour y asigna pasajeros fácilmente antes de llegar al hotel.",
  },
  {
    title: "Control de anticipos, abonos y saldos",
    description:
      "Lleva cada pago por transferencia o efectivo al día, sin depender de hojas de Excel.",
  },
  {
    title: "Estados de cuenta PDF con tu logo",
    description:
      "Envía comprobantes y desgloses profesionales con la identidad de tu agencia en un clic.",
  },
  {
    title: "Soporte directo por WhatsApp",
    description:
      "Acompañamiento real de nuestro equipo en México para resolver dudas en tus salidas.",
  },
] as const;

interface ProPlanCardProps {
  subscription: SubscriptionOutput;
  /** Solo se ofrece con Payment Link configurado en la API (`stripePaymentLink`). */
  onPayWithCard?: () => void;
  /** Sin datos SPEI configurados en la API no se recibe y el botón queda deshabilitado. */
  onPayWithSpei?: () => void;
}

const PRIMARY_BUTTON_CLASS =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-3 py-3.5 sm:px-6 text-sm font-bold text-white shadow-md shadow-indigo-200 transition-all hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:bg-indigo-600 disabled:active:scale-100";
const SECONDARY_BUTTON_CLASS =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50 px-3 py-3.5 sm:px-6 text-sm font-bold text-indigo-700 transition-all hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-indigo-50";

/**
 * Separa el importe de su divisa para el bloque de precio ("$999.00" grande, "MXN/mes" chico)
 * sin dejar de usar el formato oficial de `formatCurrency` ("$999.00 MXN").
 */
const splitCurrency = (formatted: string): { amount: string; code: string } => {
  const lastSpace = formatted.lastIndexOf(" ");
  return lastSpace > 0
    ? { amount: formatted.slice(0, lastSpace), code: formatted.slice(lastSpace + 1) }
    : { amount: formatted, code: "" };
};

/** Tarjeta derecha: Plan Agencia PRO, beneficios y botones de pago (tarjeta o SPEI). */
export function ProPlanCard({ subscription, onPayWithCard, onPayWithSpei }: ProPlanCardProps) {
  // Una baja programada conserva el plan hasta la fecha de corte: no se ofrece volver a pagar.
  const isActive =
    subscription.status === SUBSCRIPTION_STATUS.ACTIVE ||
    (subscription.status === SUBSCRIPTION_STATUS.CANCEL_SCHEDULED && !subscription.isReadOnly);
  const { hasCard, hasSpei } = getAvailablePaymentChannels(subscription);
  const price = splitCurrency(formatCurrency(subscription.priceMxn, { currency: "MXN" }));

  return (
    <section className="relative overflow-hidden rounded-3xl border-2 border-indigo-500/20 bg-white p-6 shadow-lg shadow-indigo-100/40 sm:p-8">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
          Recomendado para tu agencia
        </span>
        <div className="sm:text-right">
          <p>
            <span className="text-3xl font-extrabold text-slate-900">{price.amount}</span>
            <span className="text-xs font-medium text-slate-500"> {price.code}/mes</span>
          </p>
          <p className="text-[11px] text-slate-400">IVA incluido • Sin plazos forzosos</p>
        </div>
      </div>

      <h3 className="mt-4 text-2xl font-black text-slate-900">Plan Agencia PRO</h3>
      <p className="mt-1 text-sm text-slate-600">
        Controla lugares, cobranza, habitaciones y abordaje desde un solo lugar.
      </p>

      <div className="my-5 border-t border-slate-100" />

      <ul className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {PRO_BENEFITS.map((benefit) => (
          <li key={benefit.title} className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{benefit.title}</p>
              <p className="text-xs leading-relaxed text-slate-600">{benefit.description}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
        {isActive ? (
          <p className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-700">
            {subscription.status === SUBSCRIPTION_STATUS.CANCEL_SCHEDULED
              ? "Tu Plan Agencia PRO sigue activo hasta tu fecha de corte."
              : "Tu Plan Agencia PRO está activo."}
          </p>
        ) : (
          <>
            {hasCard && (
              <button
                type="button"
                onClick={onPayWithCard}
                disabled={!onPayWithCard}
                className={PRIMARY_BUTTON_CLASS}
              >
                <CreditCard className="h-5 w-5" aria-hidden />
                <span>Activar Plan con Tarjeta</span>
                <span className="text-indigo-200" aria-hidden>
                  →
                </span>
              </button>
            )}
            {(hasSpei || hasCard) && (
              <button
                type="button"
                onClick={onPayWithSpei}
                disabled={!onPayWithSpei}
                className={hasCard ? SECONDARY_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
              >
                <Landmark className={hasCard ? "h-5 w-5 text-indigo-600" : "h-5 w-5"} aria-hidden />
                <span>Pagar por Transferencia SPEI</span>
                {!hasCard && (
                  <span className="hidden text-indigo-200 sm:inline" aria-hidden>
                    →
                  </span>
                )}
              </button>
            )}
            {/* Un canal sin configurar en la API (`SUBSCRIPTION_*`) no se ofrece; el aviso solo sale
                si no queda ninguno utilizable o si con tarjeta falta SPEI. */}
            {!hasCard && !hasSpei && (
              <p className="text-center text-[11px] text-slate-500">
                Los medios de pago aún no están disponibles. Contacta a TripAgent para activar tu
                plan.
              </p>
            )}
            {hasCard && !hasSpei && (
              <p className="text-center text-[11px] text-slate-500">
                Uno de los medios de pago aún no está disponible.
              </p>
            )}
            {(hasCard || hasSpei) && (
              <div className="pt-1 text-center">
                <p className="text-xs font-medium text-balance text-slate-600">
                  <Lock
                    className="-mt-0.5 mr-1.5 inline-block h-3.5 w-3.5 align-middle text-emerald-600"
                    aria-hidden
                  />
                  {hasCard
                    ? "Pagos seguros con tarjeta o transferencia SPEI"
                    : "Pago seguro por SPEI • Activación en menos de 15 min en horario hábil (lunes y martes de 9:00 a. m. a 5:00 p. m.)"}
                </p>
                {hasSpei && (
                  <p className="mt-1 text-xs text-balance text-slate-500">
                    Verás tu CLABE y referencia única al continuar. Si transfieres fuera de horario,
                    activamos tu plan en la siguiente ventana hábil.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
