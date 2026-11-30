import type { FieldPath } from "react-hook-form";
import type { ApiIssue } from "@/lib/api-issue";
import type { BookingInput } from "../schemas/booking.schema";

/** Campo del formulario al que apunta un error del servidor, con el paso donde se captura. */
export interface RegisterFieldError {
  field: FieldPath<BookingInput>;
  message: string;
  /** 0 = titular, n = acompañante n, `companionCount + 1` = revisión. */
  step: number;
}

// El formulario tiene la misma forma que el cuerpo (`toPublicRegisterInput` solo cambia el valor
// de los teléfonos), así que el `path` de la API es el nombre del campo. El país de un teléfono no
// tiene campo propio en pantalla: su error se muestra en el teléfono.
const MAIN_FIELDS = new Map<
  string,
  | "fullName"
  | "whatsappPhone"
  | "email"
  | "birthDate"
  | "boardingPoint"
  | "emergencyContactName"
  | "emergencyContactPhone"
>([
  ["fullName", "fullName"],
  ["whatsappPhone", "whatsappPhone"],
  ["whatsappCountry", "whatsappPhone"],
  ["email", "email"],
  ["birthDate", "birthDate"],
  ["boardingPoint", "boardingPoint"],
  ["emergencyContactName", "emergencyContactName"],
  ["emergencyContactPhone", "emergencyContactPhone"],
  ["emergencyContactCountry", "emergencyContactPhone"],
]);

const COMPANION_FIELDS = new Map<
  string,
  | "fullName"
  | "whatsappPhone"
  | "email"
  | "birthDate"
  | "boardingPoint"
  | "emergencyContactName"
  | "emergencyContactPhone"
  | "passengerType"
>([...MAIN_FIELDS, ["passengerType", "passengerType"]]);

/** "Titular" / "Acompañante n" del primer segmento del `path`, o `null` si no es de una persona. */
const describeIssueOwner = (path: ApiIssue["path"]): string | null => {
  if (path[0] === "mainClient") return "Titular";
  const index = path[1];
  return path[0] === "companions" &&
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0
    ? `Acompañante ${index + 1}`
    : null;
};

/**
 * Ubica cada `issue` del 400 de `POST /bookings/public/register` en su campo del formulario.
 * Lo que no tiene campo (`token`, `hasCompanions`, un acompañante que ya no existe, un `path`
 * desconocido) no se devuelve: solo viaja en el aviso. Un campo repetido conserva el primer mensaje.
 */
export function mapRegisterIssues(
  issues: readonly ApiIssue[],
  companionCount: number,
): RegisterFieldError[] {
  const result = new Map<FieldPath<BookingInput>, RegisterFieldError>();
  const add = (field: FieldPath<BookingInput>, message: string, step: number): void => {
    if (!result.has(field)) result.set(field, { field, message, step });
  };

  for (const { path, message } of issues) {
    if (path.length === 1 && path[0] === "privacyNoticeAccepted") {
      add("privacyNoticeAccepted", message, companionCount + 1);
    } else if (path.length === 2 && path[0] === "mainClient") {
      const key = MAIN_FIELDS.get(String(path[1]));
      if (key) add(`mainClient.${key}`, message, 0);
    } else if (path.length === 3 && path[0] === "companions") {
      const index = path[1];
      const key = COMPANION_FIELDS.get(String(path[2]));
      if (
        key &&
        typeof index === "number" &&
        Number.isInteger(index) &&
        index >= 0 &&
        index < companionCount
      ) {
        add(`companions.${index}.${key}`, message, index + 1);
      }
    }
  }
  return [...result.values()];
}

/** Paso con el primer error (el más cercano al inicio del formulario), o `null` sin errores. */
export const getFirstErrorStep = (fieldErrors: readonly RegisterFieldError[]): number | null =>
  fieldErrors.length > 0 ? Math.min(...fieldErrors.map(({ step }) => step)) : null;

/**
 * Texto del aviso para el viajero: el primer error con su persona ("Acompañante 2: …") y cuántos
 * más hay. Sin errores bien formados da `null` (el llamador usa su mensaje genérico).
 */
export function describeRegisterIssues(issues: readonly ApiIssue[]): string | null {
  const [first, ...rest] = issues;
  if (!first) return null;
  const owner = describeIssueOwner(first.path);
  const text = owner ? `${owner}: ${first.message}` : first.message;
  if (rest.length === 0) return text;
  return `${text} (y ${rest.length} ${rest.length === 1 ? "error más" : "errores más"})`;
}
