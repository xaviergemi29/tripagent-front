import type { ApiError } from "@/lib/api-client";
import { MINOR_HOLDER_ERROR } from "@/shared/utils/tour-date.util";

/** Aviso cuando el WhatsApp elegido como titular pertenece a un menor registrado (400 de la API). */
export const TRANSFER_MINOR_HOLDER_MESSAGE =
  "Ese WhatsApp pertenece a un menor según su fecha de nacimiento. El titular de la reserva debe ser adulto: usa el número de una persona mayor de 18 años.";

/** Campos del formulario de transferencia que la API puede señalar en `issues`. */
export const TRANSFER_ISSUE_FIELDS = [
  "fullName",
  "whatsapp",
  "email",
  "isMinor",
  "boardingPointId",
  "emergencyContactName",
  "emergencyContactPhone",
] as const;
export type TransferIssueField = (typeof TRANSFER_ISSUE_FIELDS)[number];

/** Los países se señalan en su teléfono. */
const ISSUE_FIELD_ALIASES: Record<string, TransferIssueField> = {
  whatsappCountry: "whatsapp",
  emergencyContactCountry: "emergencyContactPhone",
};

/** `issues` de un 400 que corresponden a un campo del formulario (el primero por campo). */
export const mapTransferIssues = (
  error: ApiError,
): Array<{ field: TransferIssueField; message: string }> => {
  const seen = new Set<TransferIssueField>();
  return (error.issues ?? []).flatMap((issue) => {
    const head = String(issue.path[0] ?? "");
    const field =
      ISSUE_FIELD_ALIASES[head] ??
      (TRANSFER_ISSUE_FIELDS as readonly string[]).find((name) => name === head);
    if (!field || seen.has(field as TransferIssueField)) return [];
    seen.add(field as TransferIssueField);
    return [{ field: field as TransferIssueField, message: issue.message }];
  });
};

/**
 * Mensaje en español para un error de `PATCH /bookings/:bookingId/transfer`. El titular menor llega
 * en `error` (no en `issues`); un 400 de validación usa su primer `issue`; el resto, el mensaje de
 * la API (ya en español) o uno genérico.
 */
export const describeTransferError = (error: ApiError): string => {
  if (error.message === MINOR_HOLDER_ERROR) return TRANSFER_MINOR_HOLDER_MESSAGE;
  const [firstIssue] = error.issues ?? [];
  if (error.status === 400 && firstIssue) return firstIssue.message;
  return error.message || "Ocurrió un error al procesar la transferencia. Intenta de nuevo.";
};
