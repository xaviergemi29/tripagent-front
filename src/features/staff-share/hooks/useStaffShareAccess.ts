import { useMutation, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { apiClient, type ApiError } from "@/lib/api-client";
import { STAFF_SHARE_KEYS } from "@/shared/api/query-keys";
import { useBoardingMutation, type BoardingVariables } from "@/features/boarding/hooks/useBoarding";
import { BOARDING_REFETCH_MS } from "@/features/boarding/utils/boarding.util";
import {
  staffShareOutputSchema,
  type StaffPinVerificationOutput,
  type StaffShareOutput,
  type VerifyStaffPinInput,
} from "../schemas/staff-share.schema";
import {
  clearStaffAccess,
  parseStaffAccess,
  readStaffAccessSnapshot,
  saveStaffAccess,
  subscribeStaffAccess,
} from "../utils/staff-access-storage.util";

export const STAFF_ACCESS_HEADER = "X-Staff-Token";
const STAFF_TOKEN_INVALID = "STAFF_TOKEN_INVALID";

const staffHeaders = (staffAccessToken: string) => ({ [STAFF_ACCESS_HEADER]: staffAccessToken });
const staffShareUrl = (token: string) => `/public/staff-share/${encodeURIComponent(token)}`;

/**
 * Acceso guardado del coordinador en este navegador: `undefined` mientras se hidrata (el servidor no
 * lee `localStorage`), `null` sin acceso vigente y el acceso verificado si lo hay.
 */
export function useStaffAccess(token: string): StaffPinVerificationOutput | null | undefined {
  const raw = useSyncExternalStore(
    subscribeStaffAccess,
    () => readStaffAccessSnapshot(token),
    () => undefined,
  );
  return raw === undefined ? undefined : parseStaffAccess(raw);
}

/** `POST /public/staff-share/:token/verify-pin`: guarda el acceso de 48 h al verificar. */
export function useVerifyStaffPin(token: string) {
  return useMutation<StaffPinVerificationOutput, ApiError, VerifyStaffPinInput>({
    mutationFn: (input) =>
      apiClient.post<never, StaffPinVerificationOutput>(
        `${staffShareUrl(token)}/verify-pin`,
        input,
      ),
    onSuccess: (access) => saveStaffAccess(token, access),
  });
}

/**
 * Croquis y pasajeros del enlace (con el acceso del PIN). Se vuelve a pedir cada 15 s con la pestaña
 * visible: alimenta el pase de lista y el croquis. Un 401 `STAFF_TOKEN_INVALID` (acceso vencido, PIN o
 * enlace regenerado) borra el acceso guardado y la pantalla vuelve a pedir el PIN; un 404 deja los
 * últimos datos con un aviso (enlace vencido o reemplazado).
 */
export function useStaffShareData(token: string, staffAccessToken: string | null) {
  return useQuery<StaffShareOutput, ApiError>({
    queryKey: STAFF_SHARE_KEYS.byToken(token),
    queryFn: async () => {
      try {
        const raw = await apiClient.get<never, unknown>(staffShareUrl(token), {
          headers: staffHeaders(staffAccessToken ?? ""),
        });
        return staffShareOutputSchema.parse(raw);
      } catch (error) {
        if ((error as Partial<ApiError>).status === 401) clearStaffAccess(token);
        throw error;
      }
    },
    enabled: staffAccessToken !== null,
    refetchInterval: BOARDING_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    // Un 4xx no mejora reintentando; las fallas de red o del servidor sí.
    retry: (failureCount, error) => error.status >= 500 && failureCount < 2,
  });
}

export const isStaffTokenInvalid = (error: ApiError | null | undefined): boolean =>
  error?.status === 401 && (error.code === undefined || error.code === STAFF_TOKEN_INVALID);

/** Marca optimista del pase de lista del enlace (misma lógica que la del Centro de Control). */
export function useSetStaffShareBoarding(token: string, staffAccessToken: string) {
  return useBoardingMutation<StaffShareOutput, StaffShareOutput["passengers"][number]>({
    queryKey: STAFF_SHARE_KEYS.byToken(token),
    request: ({ id, boarded }: BoardingVariables) =>
      apiClient.patch<never, { boardingKey: string; boardedAt: string | null }>(
        `${staffShareUrl(token)}/boarding/${encodeURIComponent(id)}`,
        { boarded },
        { headers: staffHeaders(staffAccessToken) },
      ),
    matches: (passenger, id) => passenger.boardingKey === id,
    onRejected: (error) => {
      if (error.status === 401) clearStaffAccess(token);
    },
  });
}
