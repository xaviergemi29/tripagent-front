import { z } from "zod";
import { phoneCountrySchema, refinePhone } from "@/shared/schemas/phone.schema";
import type { PhoneCountry } from "@/shared/utils/phone.util";

/**
 * Verificación del titular en el Magic Link (`POST /magic-tokens/:token/verify-holder`): antes de
 * ver o capturar datos personales, el titular confirma el WhatsApp con el que apartó. La API
 * compara contra el titular de la reserva y, si coincide, devuelve un `holderAccessToken` de 24 h
 * que viaja en el header `X-Holder-Token` de la búsqueda de viajeros y del registro.
 */
export const holderVerificationFormSchema = z
  .object({
    whatsappPhone: z.string().trim(),
    whatsappCountry: phoneCountrySchema,
  })
  .superRefine((data, ctx) => {
    refinePhone(
      ctx,
      data.whatsappPhone,
      data.whatsappCountry,
      ["whatsappPhone"],
      "Escribe tu número de WhatsApp",
    );
  });

export type HolderVerificationFormInput = z.input<typeof holderVerificationFormSchema>;

/** Cuerpo de `verify-holder`: el número en E.164 con su país. */
export interface HolderVerificationInput {
  whatsappPhone: string;
  whatsappCountry: PhoneCountry;
}

/** Datos guardados del titular que la API entrega solo después de verificarlo (sin datos de salud). */
export const holderPrefillOutputSchema = z.object({
  fullName: z.string().nullish(),
  whatsappPhone: z.string().nullish(),
  whatsappCountry: z.string().nullish(),
  email: z.string().nullish(),
  emergencyContactName: z.string().nullish(),
  emergencyContactPhone: z.string().nullish(),
  emergencyContactCountry: z.string().nullish(),
  birthDate: z.string().nullish(),
  boardingPoint: z.string().nullish(),
});

export type HolderPrefillOutput = z.output<typeof holderPrefillOutputSchema>;

export const holderVerificationOutputSchema = z.object({
  holderAccessToken: z.string().min(1),
  /** ISO; la sesión deja de servir al vencer (24 h). */
  expiresAt: z.string().min(1),
  prefillData: holderPrefillOutputSchema,
});

export type HolderVerificationOutput = z.output<typeof holderVerificationOutputSchema>;

/** Sesión del titular recordada en el navegador (lo que responde la API + cuándo se guardó). */
export const storedHolderSessionSchema = holderVerificationOutputSchema.extend({
  savedAt: z.number(),
});

export type StoredHolderSessionOutput = z.output<typeof storedHolderSessionSchema>;
