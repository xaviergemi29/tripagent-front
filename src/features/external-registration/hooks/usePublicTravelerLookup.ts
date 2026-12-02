import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { isApiError } from "@/lib/api-error";
import type { TravelerOutput } from "@/features/travelers/schemas/traveler.schema";
import { PUBLIC_TRAVELER_LOOKUP_KEYS } from "@/shared/api/query-keys";
import { HOLDER_ERROR_CODE, HOLDER_TOKEN_HEADER } from "@/shared/constants/domain.constants";

interface PublicTravelerLookupOptions {
  /** Token de la verificación del titular (`X-Holder-Token`); sin él la API responde 401. */
  holderAccessToken: string;
  /** La API rechazó el token del titular (venció): hay que volver a verificar el número. */
  onHolderSessionExpired: () => void;
}

export function usePublicTravelerLookup(
  magicToken: string,
  { holderAccessToken, onHolderSessionExpired }: PublicTravelerLookupOptions,
) {
  const queryClient = useQueryClient();

  /** `phone` en E.164 (el "+" viaja codificado como %2B). */
  const lookupTraveler = async (phone: string): Promise<TravelerOutput | null> => {
    if (!phone) return null;

    try {
      const result = await queryClient.fetchQuery({
        queryKey: PUBLIC_TRAVELER_LOOKUP_KEYS.byPhone(magicToken, phone),
        queryFn: () =>
          apiClient.get<never, TravelerOutput>(
            `/magic-tokens/${magicToken}/lookup-traveler?phone=${encodeURIComponent(phone)}`,
            { headers: { [HOLDER_TOKEN_HEADER]: holderAccessToken } },
          ),
        staleTime: 1000 * 60 * 10, // 10 min de caché
      });

      return result || null;
    } catch (error) {
      // Una búsqueda fallida nunca bloquea el registro; solo una sesión vencida pide reverificar.
      if (isApiError(error) && error.code === HOLDER_ERROR_CODE.HOLDER_TOKEN_INVALID) {
        onHolderSessionExpired();
      }
      return null;
    }
  };

  return { lookupTraveler };
}
