import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiError } from "@/lib/api-client";
import { TOUR_DASHBOARD_KEYS } from "@/shared/api/query-keys";
import type { StaffShareGenerateOutput } from "@/features/staff-share/schemas/staff-share.schema";
import type { TourDashboardOutput } from "../schemas/tour-dashboard.schema";

/**
 * Enlace de la lista de abordaje y el croquis para el coordinador (staff), con PIN de 4 dígitos.
 * Generar y regenerar son la misma llamada: la API crea el enlace y el PIN o reemplaza los anteriores,
 * que dejan de servir (también los accesos ya verificados). Ambas
 * mutaciones actualizan el Centro de Control (`staffShare` viaja en `GET /dashboards/:tourId`).
 */
export function useGenerateStaffShare(tourId: string) {
  const queryClient = useQueryClient();

  return useMutation<StaffShareGenerateOutput, ApiError, void>({
    mutationFn: () =>
      apiClient.post<never, StaffShareGenerateOutput>(`/tours/${tourId}/staff-share`),
    onSuccess: ({ token, pin, expiresAt }) => {
      // Se refleja de inmediato en el diálogo; la invalidación confirma con la API.
      queryClient.setQueryData<TourDashboardOutput>(TOUR_DASHBOARD_KEYS.detail(tourId), (old) =>
        old ? { ...old, staffShare: { token, pin, expiresAt, isExpired: false } } : old,
      );
      void queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.detail(tourId) });
      toast.success("Enlace y PIN para staff listos");
    },
    onError: (error) => {
      toast.error("No se pudo generar el enlace", { description: error.message });
    },
  });
}

export function useRevokeStaffShare(tourId: string) {
  const queryClient = useQueryClient();

  return useMutation<{ token: null }, ApiError, void>({
    mutationFn: () => apiClient.delete<never, { token: null }>(`/tours/${tourId}/staff-share`),
    onSuccess: () => {
      queryClient.setQueryData<TourDashboardOutput>(TOUR_DASHBOARD_KEYS.detail(tourId), (old) =>
        old ? { ...old, staffShare: null } : old,
      );
      void queryClient.invalidateQueries({ queryKey: TOUR_DASHBOARD_KEYS.detail(tourId) });
      toast.success("Enlace desactivado", {
        description: "El enlace y el PIN anteriores ya no sirven.",
      });
    },
    onError: (error) => {
      toast.error("No se pudo desactivar el enlace", { description: error.message });
    },
  });
}
