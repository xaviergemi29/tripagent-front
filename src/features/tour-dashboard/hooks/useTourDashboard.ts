import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TourDashboardOutput, VehicleOutput } from "../schemas/tour-dashboard.schema";
import { apiClient, ApiError } from "@/lib/api-client";
import { toast } from "sonner";
import {
  CONFLICT_CODE,
  type Currency,
  PASSENGER_ROLE,
  type TourCancellationReason,
} from "@/shared/constants/domain.constants";
import type {
  TransferPassengerInput,
  TransferPassengerOutput,
} from "../schemas/transfer-passenger.schema";
import {
  MUTATION_KEYS,
  TOUR_DASHBOARD_KEYS,
  TOUR_KEYS,
  TOUR_SEAT_KEYS,
  VEHICLE_KEYS,
} from "@/shared/api/query-keys";
import { invalidateBookingChange } from "@/shared/api/invalidate-booking-change";
import type {
  BookingResolutionInput,
  BookingResolutionOutput,
} from "../schemas/booking-resolution.schema";
import { notifyRefundableSurplus } from "./useBookingActions";

/** Se envía una unidad de la agencia (`vehicleId`) o una plantilla del catálogo (`templateId`). */
export type AssignVehicleInput =
  | { tourId: string; vehicleId: string; templateId?: never }
  | { tourId: string; templateId: string; vehicleId?: never };

/** Respuesta (ya desenvuelta) de `PATCH /tours/:id/vehicle`: el tour + asientos liberados. */
export interface AssignVehicleOutput {
  id: string;
  vehicleId: string | null;
  /** Capacidad total del tour ya ajustada a la unidad (2026-11-29). */
  maxCapacity?: number;
  releasedSeats?: { passengers: number; blocked: number };
  /** `null` si la unidad no obligó a bajar la capacidad total del tour. */
  capacityAdjustment?: { previousMaxCapacity: number; newMaxCapacity: number } | null;
}

// ============================================================================
// 1. CAPA DE RED (Axios API Client)
// ============================================================================
const fetchDashboardByTourIdApi = async (tourId: string): Promise<TourDashboardOutput> => {
  return apiClient.get<never, TourDashboardOutput>(`/dashboards/${tourId}`);
};

const fetchVehiclesApi = async (): Promise<VehicleOutput[]> => {
  return apiClient.get<never, VehicleOutput[]>(`/vehicles`);
};

// ============================================================================
// 2. HOOKS DE QUERIES (Lectura)
// ============================================================================
export function useTourDashboardByTourId(tourId: string) {
  return useQuery({
    queryKey: TOUR_DASHBOARD_KEYS.detail(tourId),
    queryFn: () => fetchDashboardByTourIdApi(tourId),
    enabled: !!tourId,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
}
export function useVehicles() {
  return useQuery({
    queryKey: VEHICLE_KEYS.all,
    queryFn: fetchVehiclesApi,
  });
}

// ============================================================================
// 3. HOOKS DE MUTACIONES (Escritura y Optimistic UI)
// ============================================================================
export function useAssignVehicleToTour() {
  const queryClient = useQueryClient();

  return useMutation({
    // La API libera siempre los asientos y bloqueos cuya etiqueta no existe en el nuevo layout,
    // responde 409 `VEHICLE_CAPACITY_INSUFFICIENT` si la unidad no alcanza para los lugares ocupados
    // + staff y baja `maxCapacity` al tamaño de la unidad si es menor (`capacityAdjustment`).
    mutationFn: ({ tourId, vehicleId, templateId }: AssignVehicleInput) =>
      apiClient.patch<never, AssignVehicleOutput>(
        `/tours/${tourId}/vehicle`,
        templateId ? { templateId } : { vehicleId },
      ),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.detail(variables.tourId) });
      // Con templateId la API pudo crear la unidad de la agencia para esa plantilla.
      queryClient.invalidateQueries({ queryKey: VEHICLE_KEYS.all });
      queryClient.invalidateQueries({ queryKey: TOUR_SEAT_KEYS.byTour(variables.tourId) });
      // `maxCapacity` pudo cambiar: el formulario de edición y el listado de tours lo muestran.
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.detail(variables.tourId) });
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.lists() });

      const released = data?.releasedSeats;
      const parts = [
        released?.passengers
          ? `${released.passengers} pasajero(s) volvieron a "Faltan por acomodar"`
          : null,
        released?.blocked ? `${released.blocked} bloqueo(s) de staff se quitaron` : null,
      ].filter(Boolean);
      const adjustment = data?.capacityAdjustment;
      toast.success(
        adjustment
          ? `Vehículo asignado. La capacidad del tour se ajustó a ${adjustment.newMaxCapacity} lugares.`
          : "Vehículo asignado correctamente.",
        {
          description: parts.length
            ? `${parts.join(" y ")} porque su asiento no existe en la nueva unidad.`
            : undefined,
        },
      );
    },
    onError: (error: ApiError, variables) => {
      if (error?.code === CONFLICT_CODE.VEHICLE_CAPACITY_INSUFFICIENT) {
        // El modal muestra el mensaje en línea; los datos del Centro de Control estaban desfasados.
        queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.detail(variables.tourId) });
        return;
      }
      toast.error("Error al asignar el vehículo", {
        description: error.message || "No se pudo completar la asignación",
      });
    },
  });
}

export function useAddPassengerToBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId, tourId }: { bookingId: string; tourId: string }) =>
      apiClient.post(`/bookings/${bookingId}/add-passenger`, { tourId }),
    onSuccess: (_data, { tourId }) => {
      invalidateBookingChange(queryClient, tourId);
      toast.success("Acompañante agregado", {
        description: "El saldo pendiente ha sido ajustado.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Error al agregar pasajero", {
        description: error.message || "Verifica la disponibilidad de lugares.",
      });
    },
  });
}

export function useRemovePendingSlot() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId }: { bookingId: string }) =>
      apiClient.delete(`/bookings/${bookingId}/pending-slots`),
    onSuccess: () => {
      invalidateBookingChange(queryClient);
      toast.success("Cupo liberado", {
        description: "El lugar ha regresado al inventario y el saldo se ajustó.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Error al eliminar el acompañante", {
        description: error.message || "No se pudo eliminar el acompañante",
      });
    },
  });
}

/**
 * Transferencia de un lugar (titular o acompañante) a otra persona.
 * Si el titular cambia de WhatsApp, la API regenera el Magic Link (`tokenRegenerated`).
 */
export function useTransferPassenger() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId, data }: { bookingId: string; data: TransferPassengerInput }) =>
      apiClient.patch<never, TransferPassengerOutput>(`/bookings/${bookingId}/transfer`, data),
    onSuccess: (result) => {
      invalidateBookingChange(queryClient, result.tourId);
      toast.success(
        result.transferredPassenger.role === PASSENGER_ROLE.TITULAR
          ? "Titularidad transferida"
          : "Lugar transferido",
        {
          description: result.tokenRegenerated
            ? "Se generó un nuevo Magic Link; el enlace anterior ya no funciona."
            : undefined,
        },
      );
    },
    onError: (error: ApiError) => {
      toast.error("No se pudo transferir el lugar", {
        description: error.message || "Ocurrió un error al procesar la transferencia",
      });
    },
  });
}

export interface RemovePassengerVariables {
  bookingId: string;
  passengerId: string;
  /** Tour del Centro de Control (para invalidar solo su caché). */
  tourId?: string;
  resolution: BookingResolutionInput;
  /** Divisa del tour, solo para el aviso del saldo a favor (no se envía a la API). */
  currency?: Currency;
}

// Baja de un pasajero con resolución del dinero disponible (libro contable): retención y devolución
// combinables (tope: min(disponible, precio pactado); la API lo valida → 400). El titular no se da
// de baja por aquí (409): primero se promueve a otro titular o se cancela la reserva completa.
export function useQuickRemovePassenger() {
  const queryClient = useQueryClient();

  return useMutation<BookingResolutionOutput, ApiError, RemovePassengerVariables>({
    mutationKey: MUTATION_KEYS.bookingGroupChange,
    mutationFn: ({ bookingId, passengerId, resolution }) =>
      apiClient.patch<never, BookingResolutionOutput>(
        `/bookingPassengers/${bookingId}/passengers/${passengerId}/cancel`,
        resolution,
      ),
    onSuccess: (result, { tourId, currency }) => {
      invalidateBookingChange(queryClient, tourId);
      if (notifyRefundableSurplus(result, currency)) return;
      toast.success("Pasajero dado de baja", { description: "El asiento ha sido liberado." });
    },
    onError: (error) => {
      toast.error("Error al dar de baja", {
        description: error.message || "No se pudo cancelar al pasajero.",
      });
    },
  });
}

// ============================================================================
// CANCELACIÓN DEL TOUR POR LA AGENCIA (decisión del PM, 2026-11-14)
// ============================================================================
export interface CancelTourInput {
  tourId: string;
  reason: TourCancellationReason;
  /** Nota interna opcional (≤ 200); vacía → null en la API. */
  note?: string | null;
}

/** Respuesta (ya desenvuelta) de `POST /tours/:id/cancel`. */
export interface CancelTourOutput {
  tourId: string;
  cancelledAt: string;
  reason: TourCancellationReason;
  cancelledBookings: number;
  refundableTotal: number;
  currency: Currency;
}

const cancelTourApi = ({ tourId, ...body }: CancelTourInput): Promise<CancelTourOutput> =>
  apiClient.post<never, CancelTourOutput>(`/tours/${tourId}/cancel`, body);

/**
 * Cancela el tour: todas las reservas pasan a canceladas sin penalización y lo abonado queda como
 * saldo a reembolsar. Invalida el Centro de Control, el croquis, el listado de tours y Viajeros.
 */
export function useCancelTour() {
  const queryClient = useQueryClient();

  return useMutation<CancelTourOutput, ApiError, CancelTourInput>({
    mutationFn: cancelTourApi,
    onSuccess: (result, { tourId }) => {
      invalidateBookingChange(queryClient, tourId);
      toast.success("Tour cancelado", {
        description:
          result.refundableTotal > 0
            ? `Se cancelaron ${result.cancelledBookings} reserva(s). Registra los reembolsos conforme los transfieras.`
            : `Se cancelaron ${result.cancelledBookings} reserva(s). No hay dinero por reembolsar.`,
      });
    },
    onError: (error) => {
      toast.error("No se pudo cancelar el tour", { description: error.message });
    },
  });
}
