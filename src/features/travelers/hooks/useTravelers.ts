import { isSamePhone, parseStoredPhone } from "@/shared/utils/phone.util";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  TravelerHistoryOutput,
  TravelerInput,
  TravelerOutput,
} from "../schemas/traveler.schema";
import { apiClient, ApiError } from "@/lib/api-client";
import { toast } from "sonner";
import { TOUR_DASHBOARD_KEYS, TRAVELER_KEYS } from "@/shared/api/query-keys";
import { fetchAllPages } from "@/shared/api/fetch-all-pages";

// ============================================================================
// 2. CAPA DE RED (Axios API Client)
// ============================================================================
// Todas las páginas (la API entrega máximo 100 por página); el directorio filtra en el cliente.
const fetchTravelersApi = async (search?: string): Promise<TravelerOutput[]> => {
  return fetchAllPages<TravelerOutput>("/travelers", { search: search || undefined });
};

const updateTravelerApi = async ({
  travelerId,
  travelerData,
}: {
  travelerId: string;
  travelerData: TravelerInput;
}): Promise<TravelerOutput> => {
  return apiClient.patch<never, TravelerOutput>(`/travelers/${travelerId}`, travelerData);
};

const deleteTravelerApi = async (travelerId: string): Promise<TravelerOutput> => {
  return apiClient.delete<never, TravelerOutput>(`/travelers/${travelerId}`);
};

const fetchHistoryTravelerApi = async (travelerId: string): Promise<TravelerHistoryOutput> => {
  return apiClient.get<never, TravelerHistoryOutput>(`/travelers/${travelerId}/history`);
};

// =====================================================================z=======
// 3. HOOKS DE QUERIES (Lectura)
// ============================================================================
export function useTravelers(search?: string) {
  return useQuery({
    queryKey: TRAVELER_KEYS.lists(search),
    queryFn: () => fetchTravelersApi(search),
    staleTime: 1000 * 60,
    retry: 1,
  });
}

export function useTravelerLookup() {
  const queryClient = useQueryClient();

  /**
   * Busca al viajero por su WhatsApp (`phone` en E.164). La búsqueda de `/travelers` es parcial, así
   * que se pide por el número nacional (coincide con el E.164) y solo cuenta el viajero cuyo número es **el mismo** (antes se tomaba el primer
   * resultado, que podía ser otro viajero con esos dígitos en el correo).
   */
  const lookupTraveler = async (phone: string, tourId?: string): Promise<TravelerOutput | null> => {
    const cleanTerm = parseStoredPhone(phone).nationalNumber;
    if (cleanTerm.length < 3) return null;

    try {
      // queryClient.fetchQuery reutiliza la caché si ya existe la búsqueda,
      // evitando llamadas innecesarias a la red si el usuario vuelve a tipear lo mismo.
      const results = await queryClient.fetchQuery({
        // Con `tourId` la API agrega `isEnrolledInTour`; esa respuesta no se mezcla con la simple.
        queryKey: [...TRAVELER_KEYS.all, "lookup", cleanTerm, ...(tourId ? [tourId] : [])],
        queryFn: async () => {
          return await apiClient.get<never, TravelerOutput[]>("/travelers", {
            params: { search: cleanTerm, ...(tourId && { tourId }) },
          });
        },
        // Con `tourId` el dato cambia con cada inscripción: no se reutiliza entre aperturas.
        staleTime: tourId ? 0 : 1000 * 60 * 5,
      });

      return results.find((traveler) => isSamePhone(traveler.whatsappPhone, phone)) ?? null;
    } catch (error) {
      console.error("Error buscando viajero existente:", error);
      return null;
    }
  };

  return { lookupTraveler };
}

export function useTravelerHistory(travelerId: string | null) {
  return useQuery({
    queryKey: TRAVELER_KEYS.history(travelerId!),
    queryFn: () => fetchHistoryTravelerApi(travelerId!),
    enabled: !!travelerId,
    staleTime: 1000 * 60 * 5,
  });
}

// ============================================================================
// 4. HOOKS DE MUTACIONES (Escritura y Optimistic UI)
// ============================================================================
export function useUpdateTraveler() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateTravelerApi,
    onSuccess: (data) => {
      queryClient.setQueryData(TRAVELER_KEYS.detail(data.id!), data);
      queryClient.invalidateQueries({ queryKey: TRAVELER_KEYS.all });
      queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.all });
      toast.success("Viajero actualizado exitosamente");
    },
    onError: (error: ApiError) => {
      toast.error("Error al actualizar viajero", {
        description: error.message || "Revisa tu conexión e intenta de nuevo.",
      });
    },
  });
}

export function useDeleteTraveler() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteTravelerApi,
    onMutate: async (deletedId) => {
      await queryClient.cancelQueries({ queryKey: TRAVELER_KEYS.all });

      const previousQueries = queryClient.getQueriesData<TravelerOutput[]>({
        queryKey: TRAVELER_KEYS.all,
      });
      // Bajo ["travelers"] también viven el detalle y el historial (objetos, no listas): solo se
      // filtran las listas. Hasta el 2026-11-16 se llamaba `.filter` sobre todo, y con un historial
      // en caché la mutación fallaba antes de llamar a la API ("oldData.filter is not a function").
      queryClient.setQueriesData({ queryKey: TRAVELER_KEYS.all }, (oldData: unknown) =>
        Array.isArray(oldData)
          ? (oldData as TravelerOutput[]).filter((traveler) => traveler.id !== deletedId)
          : oldData,
      );

      return { previousQueries };
    },
    onError: (err, _deletedId, context) => {
      if (context?.previousQueries) {
        context.previousQueries.forEach(([key, data]) => {
          queryClient.setQueryData(key, data);
        });
      }
      toast.error("Error al eliminar", {
        description: err.message || "La operación no pudo completarse.",
      });
    },
    onSuccess: () => {
      // La API borra sus datos personales y conserva reservas y pagos como "Pasajero Eliminado"
      // (derecho de cancelación ARCO, 2026-11-22). Un viaje próximo o en curso responde 409.
      toast.success("Se ha eliminado el viajero");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TRAVELER_KEYS.all });
      // El nombre anonimizado también aparece en el Centro de Control de tours anteriores.
      queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.all });
    },
  });
}
