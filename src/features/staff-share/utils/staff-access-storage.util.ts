import { staffPinVerificationSchema } from "../schemas/staff-share.schema";
import type { StaffPinVerificationOutput } from "../schemas/staff-share.schema";

/**
 * Acceso del coordinador (`staffAccessToken` del PIN) en `localStorage`, por **token del enlace**:
 * dura lo que la API le dio (48 h) y solo en este navegador. Otro celular o navegador, 48 h después o
 * un enlace/PIN regenerado → se vuelve a pedir el PIN. `localStorage` puede lanzar (ventana privada):
 * cada acceso va en try/catch y, sin almacenamiento, el acceso dura lo que la pestaña siga abierta.
 */

const accessKey = (token: string): string => `tripagent_staff_${token}`;

const listeners = new Set<() => void>();
const memoryAccess = new Map<string, string>();
const notifyChange = (): void => listeners.forEach((listener) => listener());

/** Para `useSyncExternalStore`: cambios en esta pestaña y en otras (evento `storage`). */
export function subscribeStaffAccess(onChange: () => void): () => void {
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

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nada que limpiar si el almacenamiento no está disponible.
  }
}

/** Acceso guardado y vigente (`expiresAt` futuro), o `null`. */
export function parseStaffAccess(
  raw: string | null,
  now: number = Date.now(),
): StaffPinVerificationOutput | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = staffPinVerificationSchema.safeParse(json);
  if (!parsed.success) return null;
  const expiresAt = Date.parse(parsed.data.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt > now ? parsed.data : null;
}

/**
 * Texto guardado del acceso **vigente** (estable entre lecturas, como exige `useSyncExternalStore`).
 * Un acceso vencido o dañado se borra y devuelve `null`.
 */
export function readStaffAccessSnapshot(token: string): string | null {
  const raw = readStorage(accessKey(token)) ?? memoryAccess.get(token) ?? null;
  if (raw === null) return null;
  if (parseStaffAccess(raw)) return raw;
  removeStorage(accessKey(token));
  memoryAccess.delete(token);
  return null;
}

export function saveStaffAccess(token: string, access: StaffPinVerificationOutput): void {
  const raw = JSON.stringify({
    staffAccessToken: access.staffAccessToken,
    expiresAt: access.expiresAt,
  });
  try {
    window.localStorage.setItem(accessKey(token), raw);
  } catch {
    memoryAccess.set(token, raw);
  }
  notifyChange();
}

/** Borra el acceso (401 `STAFF_TOKEN_INVALID`): la pantalla vuelve a pedir el PIN. */
export function clearStaffAccess(token: string): void {
  removeStorage(accessKey(token));
  memoryAccess.delete(token);
  notifyChange();
}
