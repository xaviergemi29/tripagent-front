import { type Query, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { TourOutput, TourInput } from "../schemas/tour.schema";
import { apiClient, ApiError } from "@/lib/api-client";
import { toast } from "sonner";
import {
  LODGING_KEYS,
  TOUR_DASHBOARD_KEYS,
  TOUR_KEYS,
  TOUR_SEAT_KEYS,
} from "@/shared/api/query-keys";
import { CONFLICT_CODE } from "@/shared/constants/domain.constants";
import { fetchAllPages } from "@/shared/api/fetch-all-pages";
import { UPLOAD_TIMEOUT_MS } from "@/lib/api-config";

// ============================================================================
// 2. CAPA DE RED (Axios API Client)
// ============================================================================
// Todas las páginas (la API entrega máximo 100 por página); el listado filtra en el cliente.
const fetchToursApi = async (search?: string): Promise<TourOutput[]> => {
  return fetchAllPages<TourOutput>("/tours", { search: search || undefined });
};

const fetchTourById = async (id: string): Promise<TourOutput> => {
  return apiClient.get<never, TourOutput>(`/tours/${id}`);
};

const createTourApi = async (tourData: TourInput): Promise<TourOutput> => {
  return apiClient.post<never, TourOutput>(`/tours`, tourData);
};

const deleteTourApi = async (travelerId: string): Promise<void> => {
  return apiClient.delete(`/tours/${travelerId}`);
};

const updateTourApi = async ({
  tourId,
  tourData,
  releaseStaffSeats,
  releaseStaffLodgingSlots,
}: {
  tourId: string;
  tourData: TourInput;
  /**
   * Lo que el operador eligió liberar para bajar `staffCapacity` (respuesta a un 409
   * `STAFF_ALLOCATIONS_EXCEED_CAPACITY`): bloqueos de staff del croquis y camas de staff de los
   * hoteles. La API los libera y guarda en la misma transacción.
   */
  releaseStaffSeats?: string[];
  releaseStaffLodgingSlots?: { roomId: string; slotIndex: number }[];
}): Promise<TourOutput> => {
  return apiClient.patch<never, TourOutput>(`/tours/${tourId}`, {
    ...tourData,
    ...(releaseStaffSeats && { releaseStaffSeats }),
    ...(releaseStaffLodgingSlots && { releaseStaffLodgingSlots }),
  });
};

const uploadTourBrochureApi = async ({
  tourId,
  file,
}: {
  tourId: string;
  file: File;
}): Promise<TourOutput> => {
  const formData = new FormData();
  formData.append("brochure", file);
  return apiClient.post<never, TourOutput>(`/tours/${tourId}/brochure`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    // PDF de hasta 5 MB: más margen que el timeout general de 10 s.
    timeout: UPLOAD_TIMEOUT_MS,
  });
};

/**
 * @description Obtiene el id del tour de la respuesta de una mutación.
 * El interceptor de `apiClient` ya desenvuelve `{ data }`, pero se conserva la comprobación
 * defensiva por si la respuesta llega envuelta.
 */
export const extractTourId = (
  response: TourOutput | { data: TourOutput } | null | undefined,
): string | undefined => {
  if (typeof response === "object" && response !== null && "data" in response) {
    return response.data.id;
  }
  return response?.id;
};

// ============================================================================
// 3. HOOKS DE QUERIES (Lectura)
// ============================================================================
export function useTours(search?: string) {
  return useQuery({
    queryKey: TOUR_KEYS.lists(search),
    queryFn: () => fetchToursApi(search),
    retry: 1,
  });
}

export function useTourById(id: string | undefined) {
  return useQuery({
    queryKey: TOUR_KEYS.detail(id as string),
    queryFn: () => fetchTourById(id as string),
    enabled: !!id,
    staleTime: 1000 * 60 * 5, // 5 minutos de frescura
    retry: 1,
  });
}

// ============================================================================
// 4. HOOKS DE MUTACIONES (Escritura y Optimistic UI)
// ============================================================================
export const useCreateTour = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createTourApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.all });
      toast.success("Tour creado exitosamente");
    },
    onError: (error: ApiError) => {
      toast.error("Error al crear el tour", {
        description: error?.message || "No se pudo crear el tour",
      });
    },
  });
};

export function useUpdateTour() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateTourApi,
    onSuccess: (data) => {
      const id = extractTourId(data) as string;
      // Se vuelve a pedir el detalle: el PATCH no devuelve campos calculados como `hasPayments`.
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.detail(id) });
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.lists() });
      // El Centro de Control cuelga de otra raíz (["tour-dashboard"]) y se cachea 5 min: sin esto
      // seguiría mostrando staffCapacity, capacidad vendible, anticipo y estados anteriores.
      queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.detail(id) });
      // Liberar bloqueos de staff (`releaseStaffSeats`) cambia el croquis.
      queryClient.invalidateQueries({ queryKey: TOUR_SEAT_KEYS.byTour(id) });
      // Liberar camas de staff (`releaseStaffLodgingSlots`) cambia el tablero de hospedaje.
      queryClient.invalidateQueries({ queryKey: LODGING_KEYS.detail(id) });
      toast.success("Tour actualizado exitosamente");
    },
    onError: (error: ApiError) => {
      // El formulario lo resuelve con el diálogo para elegir qué asientos y camas de staff liberar.
      if (error?.code === CONFLICT_CODE.STAFF_ALLOCATIONS_EXCEED_CAPACITY) return;
      // El formulario marca `maxCapacity` y avisa con su propio mensaje (candado tour ↔ vehículo).
      if (error?.code === CONFLICT_CODE.MAX_CAPACITY_EXCEEDS_VEHICLE) return;
      toast.error("Error al actualizar", {
        description: error?.message || "Revisa al actualizar el tour.",
      });
    },
  });
}

/** Consulta del listado (`TOUR_KEYS.lists(search)` = ["tours", { search }]). */
const isTourListQuery = (query: Query) => {
  const [, scope] = query.queryKey;
  return query.queryKey.length === 2 && typeof scope === "object" && scope !== null;
};

export function useDeleteTour() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteTourApi,
    onMutate: async (deletedId) => {
      // El listado vive en `TOUR_KEYS.lists(search)`, no en `TOUR_KEYS.all` (hasta el 2026-11-16 se
      // escribía en ["tours"] y la fila no desaparecía hasta recargar). Solo listas: el detalle y
      // los asientos también cuelgan de ["tours"].
      const listFilter = { queryKey: TOUR_KEYS.all, predicate: isTourListQuery };
      await queryClient.cancelQueries(listFilter);
      const previousTours = queryClient.getQueriesData<TourOutput[]>(listFilter);
      queryClient.setQueriesData<TourOutput[]>(listFilter, (tours) =>
        tours?.filter((tour) => tour.id !== deletedId),
      );

      return { previousTours };
    },
    onSuccess: () => {
      toast.success("Tour eliminado", {
        description: "Ya no aparece en tus listados ni en su folleto público.",
      });
    },
    onError: (error: ApiError, _, context) => {
      context?.previousTours.forEach(([key, tours]) => queryClient.setQueryData(key, tours));

      toast.error("Error al eliminar el tour", {
        description: error.message || "La operación no pudo completarse.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.all });
    },
  });
}

export function useUploadTourBrochure() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadTourBrochureApi,
    onSuccess: (data) => {
      queryClient.setQueryData(TOUR_KEYS.detail(data.id!), data);
      queryClient.invalidateQueries({ queryKey: TOUR_KEYS.all });
    },
    onError: (error: ApiError) => {
      toast.error("Error al subir el PDF", {
        description:
          error?.message || "El tour se guardó, pero el folleto falló. Intenta editarlo.",
      });
    },
  });
}
