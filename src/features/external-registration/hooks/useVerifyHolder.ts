import { useMutation } from "@tanstack/react-query";
import { apiClient, type ApiError } from "@/lib/api-client";
import type {
  HolderVerificationInput,
  HolderVerificationOutput,
} from "../schemas/holder-verification.schema";

/**
 * `POST /magic-tokens/:token/verify-holder`: confirma que quien abre el Magic Link es el titular.
 * Los errores (401 `HOLDER_MISMATCH`, 429, 409 `REGISTRATION_CLOSED`) los muestra la tarjeta junto
 * al campo, sin toast: el viajero corrige el número ahí mismo.
 */
export function useVerifyHolder(magicToken: string) {
  return useMutation<HolderVerificationOutput, ApiError, HolderVerificationInput>({
    mutationFn: (input) =>
      apiClient.post<never, HolderVerificationOutput>(
        `/magic-tokens/${magicToken}/verify-holder`,
        input,
      ),
  });
}
