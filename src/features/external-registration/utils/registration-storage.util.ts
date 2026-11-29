import {
  storedHolderSessionSchema,
  type HolderVerificationOutput,
  type StoredHolderSessionOutput,
} from "../schemas/holder-verification.schema";
import {
  registrationDraftSchema,
  type RegistrationDraftOutput,
} from "../schemas/registration-draft.schema";
import type { BookingInput } from "../schemas/booking.schema";

/**
 * Sesión del titular y borrador del registro del Magic Link en `localStorage`.
 *
 * - Ambos se guardan por **token del Magic Link** (identifica a una sola reserva; si la agencia lo
 *   regenera al transferir la titularidad, lo guardado con el anterior deja de usarse).
 * - `localStorage` puede lanzar (ventana privada, sitio bloqueado): cada acceso va en try/catch y,
 *   sin almacenamiento, el viajero simplemente vuelve a confirmar su número o pierde el borrador.
 */

/** La sesión del titular dura 24 h (la API firma el token con la misma vigencia). */
export const HOLDER_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/** Un borrador más viejo que esto se descarta (datos personales que ya nadie va a enviar). */
const REGISTRATION_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const holderSessionKey = (token: string): string => `tripagent_holder_${token}`;
const registrationDraftKey = (token: string): string => `tripagent_registration_draft_${token}`;

const listeners = new Set<() => void>();
/** Sesiones de esta pestaña cuando `localStorage` no está disponible (no sobreviven a una recarga). */
const memorySessions = new Map<string, string>();
const notifyHolderSessionChange = (): void => listeners.forEach((listener) => listener());

/** Para `useSyncExternalStore`: cambios en esta pestaña y en otras (evento `storage`). */
export function subscribeHolderSession(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nada que limpiar si el almacenamiento no está disponible.
  }
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Sesión guardada y vigente (firmada hace menos de 24 h y sin vencer según la API), o `null`. */
export function parseHolderSession(
  raw: string | null,
  now: number = Date.now(),
): StoredHolderSessionOutput | null {
  const parsed = storedHolderSessionSchema.safeParse(parseJson(raw));
  if (!parsed.success) return null;
  const expiresAt = Date.parse(parsed.data.expiresAt);
  const isFresh = now - parsed.data.savedAt < HOLDER_SESSION_TTL_MS;
  return isFresh && Number.isFinite(expiresAt) && expiresAt > now ? parsed.data : null;
}

/**
 * Texto guardado de la sesión **vigente** (estable entre lecturas, como exige
 * `useSyncExternalStore`). Una sesión vencida o dañada se borra y devuelve `null`.
 */
export function readHolderSessionSnapshot(token: string): string | null {
  const raw = readStorage(holderSessionKey(token)) ?? memorySessions.get(token) ?? null;
  if (raw === null) return null;
  if (parseHolderSession(raw)) return raw;
  removeStorage(holderSessionKey(token));
  memorySessions.delete(token);
  return null;
}

export function saveHolderSession(token: string, session: HolderVerificationOutput): void {
  const raw = JSON.stringify({
    holderAccessToken: session.holderAccessToken,
    expiresAt: session.expiresAt,
    prefillData: session.prefillData,
    savedAt: Date.now(),
  });
  // Sin almacenamiento, la sesión dura lo que la pestaña siga abierta.
  if (!writeStorage(holderSessionKey(token), raw)) memorySessions.set(token, raw);
  notifyHolderSessionChange();
}

/**
 * Borra la sesión. Vencida en la API → el titular vuelve a la verificación. Con `notify: false`
 * (registro terminado) la pantalla no cambia: la recarga mostrará el estado siguiente.
 */
export function clearHolderSession(
  token: string,
  { notify = true }: { notify?: boolean } = {},
): void {
  removeStorage(holderSessionKey(token));
  memorySessions.delete(token);
  if (notify) notifyHolderSessionChange();
}

/** Borrador vigente del registro, o `null`. */
export function readRegistrationDraft(token: string): RegistrationDraftOutput | null {
  const parsed = registrationDraftSchema.safeParse(
    parseJson(readStorage(registrationDraftKey(token))),
  );
  if (!parsed.success || parsed.data.expiresAt <= Date.now()) {
    removeStorage(registrationDraftKey(token));
    return null;
  }
  return parsed.data;
}

/** Guarda lo capturado y el paso actual (sin la casilla de aceptación ni el token). */
export function saveRegistrationDraft(token: string, values: BookingInput, step: number): void {
  writeStorage(
    registrationDraftKey(token),
    JSON.stringify({
      savedAt: Date.now(),
      expiresAt: Date.now() + REGISTRATION_DRAFT_TTL_MS,
      step,
      values: {
        mainClient: values.mainClient,
        hasCompanions: values.hasCompanions,
        companions: values.companions,
      },
    }),
  );
}

export function clearRegistrationDraft(token: string): void {
  removeStorage(registrationDraftKey(token));
}

/**
 * La reserva ya no espera registro (el Magic Link cargó otro estado): el borrador y la sesión del
 * titular de ese token ya no sirven y se borran de este navegador.
 */
export function forgetRegistrationData(token: string): void {
  clearRegistrationDraft(token);
  clearHolderSession(token, { notify: false });
}
