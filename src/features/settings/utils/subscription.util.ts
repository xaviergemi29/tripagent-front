/**
 * Utilidades de la pestaña Suscripción. Los días y la referencia los calcula la API; aquí solo se
 * arman URLs y textos de presentación.
 */

/** Porcentaje de la prueba consumido (0–100), para la barra de progreso. */
export const getTrialConsumedPercent = (consumed: number, total: number): number =>
  total > 0 ? Math.min(100, Math.max(0, Math.round((consumed / total) * 100))) : 100;

/**
 * Payment Link de Stripe con `client_reference_id` = id de la agencia, para conciliar el pago.
 * Respeta los parámetros que ya traiga el enlace.
 */
export const buildStripeCheckoutUrl = (paymentLink: string, agencyId: string): string => {
  const url = new URL(paymentLink);
  url.searchParams.set("client_reference_id", agencyId);
  return url.toString();
};

/**
 * Canales de cobro de TripAgent que la API tiene configurados. Única fuente de verdad para el copy
 * y los botones de pago: sin Payment Link no se ofrece la tarjeta; sin datos SPEI no hay transferencia.
 */
export const getAvailablePaymentChannels = (subscription: {
  stripePaymentLink: string | null;
  speiDetails: unknown;
}): { hasCard: boolean; hasSpei: boolean } => ({
  hasCard: Boolean(subscription.stripePaymentLink),
  hasSpei: Boolean(subscription.speiDetails),
});

/** Mensaje prellenado para enviar el comprobante SPEI por WhatsApp. */
export const buildSpeiReceiptMessage = (agencyName: string, reference: string): string =>
  `¡Hola TripAgent! Adjunto mi comprobante de pago SPEI para activar el Plan PRO de mi agencia: ${agencyName} (Referencia: ${reference}).`;

/** Fecha `YYYY-MM-DD` en hora de CDMX (para `formatSpanishLongDate`), no la fecha UTC del ISO. */
export const toMexicoDateString = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

/**
 * Fecha de corte del plan para textos ("30 de noviembre de 2026"), en hora de CDMX. Lleva el año
 * porque es un compromiso de acceso (a diferencia de las fechas de un tour, que se leen en contexto).
 */
export const formatSubscriptionDate = (iso: string): string =>
  new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Mexico_City",
  }).format(new Date(iso));

/** El aviso preventivo del panel aparece cuando faltan este número de días o menos. */
export const EXPIRING_WARNING_MAX_DAYS = 5;

/** "hoy", "en 1 día" o "en N días": cuándo ocurre el vencimiento (`0` no se dice "en 0 días"). */
export const formatDaysUntil = (days: number): string =>
  days === 0 ? "hoy" : days === 1 ? "en 1 día" : `en ${days} días`;

/**
 * Clave del cierre del aviso preventivo (`sessionStorage`): ligada al estado, a la fecha del
 * vencimiento y a los días que faltan. Así reaparece si cambia el estado o la fecha (p. ej. tras
 * pagar o reprogramar) y, con la pestaña abierta, cada día, hasta el "vence hoy".
 */
export const buildExpiringDismissKey = (
  status: string,
  expiresAt: string | null | undefined,
  daysUntilExpiration: number,
): string => `${status}:${expiresAt ?? "sin-fecha"}:${daysUntilExpiration}`;
