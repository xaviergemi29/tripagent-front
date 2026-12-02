import { isApiError } from "@/lib/api-error";
import { CONFLICT_CODE } from "@/shared/constants/domain.constants";

/**
 * Mensaje en español para el aviso dentro del modal de inscripción directa. Decide con el `code`
 * y el estado, nunca con el texto del servidor; los datos capturados se conservan.
 */
export function describeDirectEnrollmentError(error: unknown): string {
  if (!isApiError(error)) return "No se pudo inscribir al grupo. Intenta de nuevo.";

  if (error.code === CONFLICT_CODE.CAPACITY_EXCEEDED) {
    const seats = error.availableSeats;
    return typeof seats === "number"
      ? `Ya no alcanzan los lugares: solo quedan ${seats}. Quita acompañantes para continuar.`
      : "Ya no alcanzan los lugares de este tour. Quita acompañantes para continuar.";
  }
  if (error.code === CONFLICT_CODE.ALREADY_BOOKED) {
    return `${error.message} Quítala del grupo para continuar.`;
  }
  if (error.status === 404) return "Este tour ya no está disponible.";
  if (error.status === 400) {
    const first = error.issues?.[0]?.message;
    const extra = (error.issues?.length ?? 0) - 1;
    if (first) return extra > 0 ? `${first} (y ${extra} más)` : first;
  }
  return error.message || "No se pudo inscribir al grupo. Intenta de nuevo.";
}
