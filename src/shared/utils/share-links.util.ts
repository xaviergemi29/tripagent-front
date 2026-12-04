import { API_BASE_URL } from "@/lib/api-config";

/**
 * @description Deja únicamente los dígitos de un teléfono (quita espacios, guiones, "+", paréntesis).
 * @param {string | null | undefined} phone - Teléfono en cualquier formato.
 * @returns {string} Solo dígitos, o string vacío si la entrada es nula.
 * @example
 * toPhoneDigits("+52 (228) 123-4567") // "522281234567"
 */
export const toPhoneDigits = (phone?: string | null): string => (phone || "").replace(/\D/g, "");

interface WhatsAppUrlOptions {
  /** Texto prellenado del chat. Se codifica con `encodeURIComponent`. */
  message?: string;
}

/**
 * Teléfono para mostrar: México en formato nacional ("228 849 2011"), otros países en formato
 * internacional ("+1 212 555 1234"). Implementación en `phone.util.ts`.
 * @example formatPhoneForDisplay("+522288492011") // "228 849 2011"
 */
export { formatPhoneForDisplay } from "./phone.util";

/**
 * @description Construye un enlace `wa.me` para abrir un chat de WhatsApp.
 * No hay integración con la API de WhatsApp; solo enlaces.
 *
 * @param {string | null | undefined} phone - Teléfono del destinatario en E.164 ("+522281234567").
 * @param {WhatsAppUrlOptions} [options] - Mensaje prellenado opcional.
 * @returns {string} URL `https://wa.me/...`.
 * `wa.me` exige la lada: sale del propio E.164 (nunca se antepone a mano).
 * @example
 * buildWhatsAppUrl("+12125551234", { message: "Hola" }) // "https://wa.me/12125551234?text=Hola"
 */
export const buildWhatsAppUrl = (
  phone: string | null | undefined,
  { message }: WhatsAppUrlOptions = {},
): string => {
  const base = `https://wa.me/${toPhoneDigits(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
};

/**
 * @description URL pública del magic link con el que el cliente registra a su grupo.
 * Solo se puede usar en el cliente (depende de `window.location.origin`).
 * @param {string} token - Token del magic link.
 * @returns {string} URL absoluta `/register?token=...`.
 */
export const buildMagicLinkUrl = (token: string): string =>
  `${window.location.origin}/register?token=${token}`;

/**
 * @description URL pública del folleto digital del tour.
 * Solo se puede usar en el cliente (depende de `window.location.origin`).
 * @param {string | undefined} tourId - Id del tour.
 * @returns {string} URL absoluta `/p/<tourId>`.
 */
export const buildBrochureUrl = (tourId: string | undefined): string =>
  `${window.location.origin}/p/${tourId}`;

/**
 * @description URL pública (solo lectura, sin cuenta) del croquis y la lista de pasajeros para el
 * coordinador del tour. Solo se puede usar en el cliente (depende de `window.location.origin`).
 * @param {string} token - Token del enlace para staff.
 * @returns {string} URL absoluta `/s/<token>`.
 */
export const buildStaffShareUrl = (token: string): string => `${window.location.origin}/s/${token}`;

/**
 * @description URL pública de un archivo subido (folleto PDF o logotipo).
 * - Desde OBS-036 la API guarda la URL absoluta de Cloudflare R2
 *   (`https://files.tripagent.mx/logos/agency-1-123.png`): se devuelve tal cual.
 * - Rutas relativas anteriores (`/uploads/brochures/x.pdf`): la API las sirve en
 *   `<origen API>/public/...`, **fuera** del prefijo `/api` que trae `NEXT_PUBLIC_API_URL`.
 *
 * @param {string} storedPath - URL o ruta guardada por la API.
 * @returns {string} URL absoluta del archivo.
 * @example
 * buildApiPublicFileUrl("https://files.tripagent.mx/brochures/tour-1.pdf")
 * // "https://files.tripagent.mx/brochures/tour-1.pdf"
 * // NEXT_PUBLIC_API_URL = "http://localhost:3001/api"
 * buildApiPublicFileUrl("/uploads/brochures/tour-1.pdf")
 * // "http://localhost:3001/public/uploads/brochures/tour-1.pdf"
 */
export const buildApiPublicFileUrl = (storedPath: string): string => {
  const trimmed = storedPath.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalizedPath = `/${trimmed.replace(/^\/+/, "")}`;
  return new URL(`/public${normalizedPath}`, API_BASE_URL).toString();
};
