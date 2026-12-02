import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { type ApiError } from "@/lib/api-client";
import { applyBoardingChange } from "../utils/boarding.util";

export interface BoardingVariables {
  id: string;
  boarded: boolean;
}

/**
 * Marca optimista: la lista cambia al instante (puntos de abordaje con mala señal) y, si la API
 * falla, se revierte con un aviso. Al responder se toma la hora del servidor solo para ese renglón
 * (sin volver a pedir toda la lista, así marcar varios seguidos no parpadea).
 */
export function useBoardingMutation<
  T extends { passengers: P[] },
  P extends { boardedAt: string | null },
>({
  queryKey,
  request,
  matches,
  onRejected,
}: {
  queryKey: QueryKey;
  request: (variables: BoardingVariables) => Promise<{ boardedAt: string | null }>;
  matches: (passenger: P, id: string) => boolean;
  /** Aviso extra cuando la API rechaza la marca (el enlace de staff lo usa para el 401). */
  onRejected?: (error: ApiError) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation<{ boardedAt: string | null }, ApiError, BoardingVariables, { previous?: T }>({
    mutationFn: request,
    onMutate: async ({ id, boarded }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<T>(queryKey);
      queryClient.setQueryData<T>(queryKey, (current) =>
        current
          ? {
              ...current,
              passengers: applyBoardingChange(current.passengers, (p) => matches(p, id), boarded),
            }
          : current,
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error("No se guardó el abordaje", { description: error.message });
      onRejected?.(error);
    },
    onSuccess: (result, { id }) => {
      queryClient.setQueryData<T>(queryKey, (current) =>
        current
          ? {
              ...current,
              passengers: current.passengers.map((p) =>
                matches(p, id) ? { ...p, boardedAt: result.boardedAt } : p,
              ),
            }
          : current,
      );
    },
  });
}
