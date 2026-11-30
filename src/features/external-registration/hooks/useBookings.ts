import { apiClient, ApiError } from "@/lib/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookingInput, BookingOutput } from "../schemas/booking.schema";
import { BOOKING_KEYS } from "@/shared/api/query-keys";
import { HOLDER_TOKEN_HEADER } from "@/shared/constants/domain.constants";
import { describeRegisterIssues } from "../utils/register-issues.util";

/** Código con el que Fastify responde una validación de Zod fallida (400). */
const VALIDATION_ERROR_CODE = "FST_ERR_VALIDATION";

// ============================================================================
// 1. CAPA DE RED (Axios API Client)
// ============================================================================
/** Registro del grupo: exige el token de la verificación del titular (`X-Holder-Token`). */
interface CreateBookingVariables {
  booking: BookingInput;
  holderAccessToken: string;
}

const createBookingApi = async ({
  booking,
  holderAccessToken,
}: CreateBookingVariables): Promise<BookingOutput> => {
  return apiClient.post<never, BookingOutput>(`/bookings/public/register`, booking, {
    headers: { [HOLDER_TOKEN_HEADER]: holderAccessToken },
  });
};

/**
 * Mensaje para el viajero. Un 400 de validación trae `issues` por campo ya en español: se muestra
 * el primero (con su persona) y cuántos más hay. Sin `issues` (o con otro código) se usa un aviso
 * genérico: el texto crudo de Zod viene en inglés y con rutas internas (`body/mainClient/…`).
 */
export const describeRegisterError = (error: ApiError): string => {
  if (error.code === VALIDATION_ERROR_CODE) {
    return (
      describeRegisterIssues(error.issues ?? []) ??
      "Algún dato no cumple el formato esperado. Revisa tu información y la de tus acompañantes e inténtalo de nuevo."
    );
  }
  return error.message || "No se pudo guardar la información";
};

// ============================================================================
// 2. HOOKS DE MUTACIONES (registro público del Magic Link; las acciones del operador viven en
//    tour-dashboard/hooks/useBookingActions)
// ============================================================================
export const useCreateBooking = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createBookingApi,
    onSuccess: () => {
      toast.success("Registro creado exitosamente");
      queryClient.invalidateQueries({ queryKey: BOOKING_KEYS.all });
    },
    onError: (error: ApiError) => {
      toast.error("Error al crear la reserva", { description: describeRegisterError(error) });
    },
  });
};
