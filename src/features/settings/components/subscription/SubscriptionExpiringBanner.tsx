"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CURRENCY, SUBSCRIPTION_STATUS } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import {
  SUBSCRIPTION_SETTINGS_HREF,
  useSubscriptionAccess,
} from "../../hooks/useSubscriptionAccess";
import type { SubscriptionOutput } from "../../schemas/subscription.schema";
import {
  EXPIRING_WARNING_MAX_DAYS,
  buildExpiringDismissKey,
  formatDaysUntil,
  formatSubscriptionDate,
  getAvailablePaymentChannels,
} from "../../utils/subscription.util";

const DISMISS_STORAGE_KEY = "tripagent_dismiss_subscription_expiring";

// sessionStorage puede lanzar (almacenamiento bloqueado): si falla, el aviso se muestra y cerrarlo
// solo dura mientras la pantalla siga abierta (estado local).
function readDismissedKey(): string | null {
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveDismissedKey(key: string): void {
  try {
    window.sessionStorage.setItem(DISMISS_STORAGE_KEY, key);
  } catch {
    // Sin almacenamiento el aviso reaparece en la siguiente navegación completa; no es un error.
  }
}

// sessionStorage es por pestaña: no hay evento que escuchar. Se lee como fuente externa para que el
// servidor no pinte el aviso (no hay almacenamiento) y el cliente lo resuelva al hidratar.
const subscribe = (): (() => void) => () => {};

/** Vencimiento que decide el aviso: fin de la prueba o fin del periodo pagado / baja programada. */
const getExpiresAt = (subscription: SubscriptionOutput): string | null =>
  subscription.status === SUBSCRIPTION_STATUS.TRIALING
    ? subscription.trialEndsAt
    : subscription.currentPeriodEndsAt;

interface ExpiringCopy {
  title: string;
  description: string;
  cta: string;
}

/** Texto y CTA por estado. `days` y la fecha vienen de la API; aquí solo se redactan. */
function buildCopy(subscription: SubscriptionOutput, days: number): ExpiringCopy {
  const when = formatDaysUntil(days);
  const expiresAt = getExpiresAt(subscription);
  const dateSuffix = expiresAt ? ` (${formatSubscriptionDate(expiresAt)})` : "";

  switch (subscription.status) {
    case SUBSCRIPTION_STATUS.TRIALING:
      return {
        title: `Tu prueba gratuita termina ${when}`,
        description:
          "Al terminar, tu cuenta pasa a modo solo lectura: podrás consultar tus tours, pero no crear ni modificar nada. Activa tu plan para seguir operando.",
        cta: `Activar plan por ${formatCurrency(subscription.priceMxn, { currency: CURRENCY.MXN })}/mes`,
      };
    case SUBSCRIPTION_STATUS.CANCEL_SCHEDULED:
      return {
        title: `Tu cancelación programada se hará efectiva ${when}`,
        description: `Después de esa fecha${dateSuffix} tu cuenta pasará a modo solo lectura. Puedes reactivar tu suscripción antes del corte.`,
        cta: "Revisar mi suscripción",
      };
    default: {
      const { hasCard, hasSpei } = getAvailablePaymentChannels(subscription);
      const nextCut = `Tu próximo corte es${dateSuffix || " pronto"}.`;
      if (hasCard) {
        return {
          title: `El periodo de tu plan vence ${when}`,
          description: `${nextCut} Consulta cómo pagar por SPEI o con tarjeta para conservar el acceso completo.`,
          cta: "Ver métodos de pago",
        };
      }
      return {
        title: `El periodo de tu plan vence ${when}`,
        description: hasSpei
          ? `${nextCut} Consulta cómo pagar por transferencia SPEI para conservar el acceso completo.`
          : `${nextCut} Consulta cómo renovar tu plan para conservar el acceso completo.`,
        cta: hasSpei ? "Cómo pagar por SPEI" : "Ver métodos de pago",
      };
    }
  }
}

/**
 * Aviso preventivo superior del panel (2026-11-30): la prueba, el periodo pagado o la baja
 * programada vencen en `EXPIRING_WARNING_MAX_DAYS` días o menos. Convive con
 * `SubscriptionReadOnlyBanner` sin repetirse: este solo aparece mientras la cuenta aún opera. Los
 * días los calcula la API (`daysUntilExpiration`); aquí no hay cálculo de fechas. Se puede cerrar
 * durante la sesión de la pestaña.
 */
export function SubscriptionExpiringBanner() {
  const { isReadOnly, subscription } = useSubscriptionAccess();
  const storedDismissedKey = useSyncExternalStore(subscribe, readDismissedKey, () => null);
  const [dismissedNowKey, setDismissedNowKey] = useState<string | null>(null);

  const days = subscription?.daysUntilExpiration ?? null;
  if (isReadOnly || !subscription || days === null || days > EXPIRING_WARNING_MAX_DAYS) {
    return null;
  }

  const dismissKey = buildExpiringDismissKey(subscription.status, getExpiresAt(subscription), days);
  if (storedDismissedKey === dismissKey || dismissedNowKey === dismissKey) return null;

  const copy = buildCopy(subscription, days);

  const handleDismiss = (): void => {
    saveDismissedKey(dismissKey);
    setDismissedNowKey(dismissKey);
  };

  // Móvil: icono + texto + "X" arriba y el CTA a todo el ancho debajo. Desde `sm`: una sola fila
  // (icono, texto, CTA, "X"); `order` reubica la "X" al final sin duplicarla.
  return (
    <div
      role="status"
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-3 border-b border-l-4 border-amber-200 border-l-amber-400 bg-amber-50 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center md:px-6"
    >
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
      <p className="text-sm wrap-break-word text-amber-900">
        <span className="font-semibold">{copy.title}.</span> {copy.description}
      </p>
      <Button
        variant="ghost"
        size="icon"
        className="-mt-2 -mr-2 min-h-9 min-w-9 shrink-0 p-2 text-amber-700 hover:bg-amber-100 hover:text-amber-900 sm:order-4 sm:mt-0 sm:mr-0"
        onClick={handleDismiss}
        aria-label="Cerrar aviso"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        asChild
        size="sm"
        variant="outline"
        className="col-span-3 w-full border-amber-300 bg-white text-amber-900 hover:bg-amber-100 sm:order-3 sm:col-span-1 sm:w-auto"
      >
        <Link href={SUBSCRIPTION_SETTINGS_HREF}>{copy.cta}</Link>
      </Button>
    </div>
  );
}
