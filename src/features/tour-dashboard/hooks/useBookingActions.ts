import { apiClient, ApiError } from "@/lib/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { QuickBookingInput, QuickBookingOutput } from "../schemas/quick-booking.schema";
import type {
  BookingResolutionInput,
  BookingResolutionOutput,
  PromoteTitularOutput,
  VoidChargeInput,
} from "../schemas/booking-resolution.schema";
import { BOOKING_KEYS, MUTATION_KEYS } from "@/shared/api/query-keys";
import type { Currency } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import { invalidateBookingChange } from "@/shared/api/invalidate-booking-change";

/**
 * Acciones del operador sobre reservas desde el Centro de Control: apartado rápido, cancelación
 * completa (con resolución del dinero), promoción de titular y anulación de cargos. (Antes vivían en `external-registration/hooks/useBookings`, la feature del portal
 * público, y creaban un ciclo de dependencias con `tour-dashboard`.)
 */

// ============================================================================
// 1. CAPA DE RED (Axios API Client)
// ============================================================================
const createQuickBookingApi = async (
  newQuickBooking: QuickBookingInput,
): Promise<QuickBookingOutput> => {
  const { tourId, ...rest } = newQuickBooking;
  return await apiClient.post<never, QuickBookingOutput>(`/bookings/${tourId}/quick-booking`, rest);
};

export interface CancelFullBookingVariables {
  bookingId: string;
  /** Tour del Centro de Control (para invalidar solo su caché). */
  tourId?: string;
  resolution: BookingResolutionInput;
}

const cancelFullBookingApi = ({ bookingId, resolution }: CancelFullBookingVariables) =>
  apiClient.patch<never, BookingResolutionOutput>(`/bookings/${bookingId}/cancel-full`, resolution);

// ============================================================================
// 2. HOOKS DE MUTACIONES
// ============================================================================
export function useQuickReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createQuickBookingApi,
    onSuccess: (_, variables) => {
      invalidateBookingChange(queryClient, variables.tourId);
    },
    onError: (error: ApiError) => {
      toast.error("Error al apartar lugares", {
        description: error?.message || "Error al generar la reserva rápida",
      });
    },
  });
}

export const useCancelFullBooking = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: MUTATION_KEYS.bookingGroupChange,
    mutationFn: cancelFullBookingApi,
    onSuccess: (_result, { tourId }) => {
      toast.success("Reserva cancelada por completo");
      queryClient.invalidateQueries({ queryKey: BOOKING_KEYS.all });
      invalidateBookingChange(queryClient, tourId);
    },
    onError: (error: ApiError) =>
      toast.error("No se pudo cancelar la reserva", { description: error.message }),
  });
};

/**
 * Promueve a un acompañante adulto a titular (`PATCH /bookings/:id/titular`): paso previo a dar de
 * baja al titular. La API rechaza a un menor (400) y regenera el Magic Link si cambia el WhatsApp.
 */
export function usePromoteTitular() {
  const queryClient = useQueryClient();
  return useMutation<
    PromoteTitularOutput,
    ApiError,
    { bookingId: string; travelerId: string; tourId?: string }
  >({
    mutationKey: MUTATION_KEYS.bookingGroupChange,
    mutationFn: ({ bookingId, travelerId }) =>
      apiClient.patch<never, PromoteTitularOutput>(`/bookings/${bookingId}/titular`, {
        travelerId,
      }),
    onSuccess: (result, { tourId }) => {
      invalidateBookingChange(queryClient, tourId ?? result.tourId);
      toast.success("Nuevo titular asignado", {
        description: result.tokenRegenerated
          ? "Se generó un nuevo Magic Link; el enlace anterior ya no funciona."
          : undefined,
      });
    },
    onError: (error) =>
      toast.error("No se pudo cambiar el titular", { description: error.message }),
  });
}

/** Anula un cargo de la reserva (`POST /bookings/:id/charges/:chargeId/void`) con su motivo. */
export function useVoidCharge(tourId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    unknown,
    ApiError,
    { bookingId: string; chargeId: string; data: VoidChargeInput; currency?: Currency }
  >({
    mutationFn: ({ bookingId, chargeId, data }) =>
      apiClient.post(`/bookings/${bookingId}/charges/${chargeId}/void`, data),
    onSuccess: () => {
      invalidateBookingChange(queryClient, tourId);
      toast.success("Cargo anulado");
    },
    onError: (error) => toast.error("No se pudo anular el cargo", { description: error.message }),
  });
}

/** Aviso tras una baja o cancelación: el saldo a favor que quedó lo calcula la API. */
export function notifyRefundableSurplus(
  result: BookingResolutionOutput | undefined,
  currency?: Currency,
): boolean {
  const surplus = result?.financialSummary?.refundableSurplus ?? 0;
  if (surplus <= 0) return false;
  toast.info(
    `Queda un saldo a favor de ${formatCurrency(surplus, { currency })}. Regístralo con "Registrar Devolución" en el estado de cuenta.`,
  );
  return true;
}
