import { z } from "zod";
import { PASSENGER_TYPE, PASSENGER_TYPES } from "@/shared/constants/domain.constants";
import { phoneCountrySchema } from "@/shared/schemas/phone.schema";

/**
 * Borrador del registro del Magic Link guardado en el navegador mientras la reserva sigue en
 * `PENDING_REGISTRATION`. Es tolerante: un campo dañado o ausente se recupera vacío en lugar de
 * descartar todo el borrador. La casilla de aceptación nunca se guarda (se acepta al enviar).
 */
const draftText = z.string().catch("");

const draftPassengerSchema = z.object({
  fullName: draftText,
  whatsappPhone: draftText,
  whatsappCountry: phoneCountrySchema.optional().catch(undefined),
  email: draftText,
  birthDate: draftText,
  emergencyContactName: draftText,
  emergencyContactPhone: draftText,
  emergencyContactCountry: phoneCountrySchema.optional().catch(undefined),
  boardingPoint: draftText,
});

export const registrationDraftSchema = z.object({
  savedAt: z.number(),
  /** Vence a los 7 días de la última edición (ms epoch). */
  expiresAt: z.number(),
  /** Paso en el que iba el viajero (base 0). */
  step: z.number().int().min(0).catch(0),
  values: z.object({
    mainClient: draftPassengerSchema,
    hasCompanions: z.boolean().catch(false),
    companions: z
      .array(
        draftPassengerSchema.extend({
          passengerType: z.enum(PASSENGER_TYPES).catch(PASSENGER_TYPE.ADULT),
        }),
      )
      .catch([]),
  }),
});

export type RegistrationDraftOutput = z.output<typeof registrationDraftSchema>;
