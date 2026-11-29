import { z } from "zod";
import {
  CANCELLATION_RESOLUTION_TYPES,
  PAYMENT_METHODS,
} from "@/shared/constants/domain.constants";

/**
 * Qué se hace con el dinero disponible al cancelar lugares: cuerpo de la baja de un pasajero
 * (`PATCH /bookingPassengers/:bookingId/passengers/:travelerId/cancel`) y de la cancelación total
 * (`PATCH /bookings/:id/cancel-full`). Espejo del schema de la API: retención y devolución
 * combinables; en tours USD la retención lleva su equivalente en pesos y la devolución pesos + TC.
 * La API valida los topes ("disponible" = pagado neto − cargos vigentes).
 */
export const bookingResolutionInputSchema = z.object({
  resolutionType: z.enum(CANCELLATION_RESOLUTION_TYPES).optional(),
  retentionAmount: z.number().min(0).optional(),
  retentionMxnEquivalent: z.number().positive().optional(),
  refund: z
    .object({
      amount: z.number().positive(),
      method: z.enum(PAYMENT_METHODS),
      referenceInfo: z.string().max(500).optional(),
      collectedAmount: z.number().positive().optional(),
      exchangeRate: z.number().positive().optional(),
    })
    .optional(),
  reason: z.string().max(300).optional(),
});

/** Resumen del libro contable que devuelven la baja, la cancelación total y anular un cargo. */
export const bookingFinancialSummaryOutputSchema = z.object({
  baseActive: z.number(),
  chargesTotal: z.number(),
  totalObligation: z.number(),
  netPaid: z.number(),
  balance: z.number(),
  refundableSurplus: z.number(),
  charge: z.object({ id: z.string(), amount: z.number() }).nullable().optional(),
  refund: z.object({ id: z.string(), amount: z.number() }).nullable().optional(),
});

/** Respuesta (desenvuelta) de la baja y de la cancelación total. */
export const bookingResolutionOutputSchema = z.object({
  message: z.string().optional(),
  freedSeats: z.number().optional(),
  financialSummary: bookingFinancialSummaryOutputSchema,
});

/** Respuesta (desenvuelta) de `PATCH /bookings/:id/titular`. */
export const promoteTitularOutputSchema = z.object({
  id: z.uuid(),
  tourId: z.uuid(),
  travelerId: z.uuid(),
  magicToken: z.string().nullable().optional(),
  tokenRegenerated: z.boolean(),
});

/** Cuerpo de `POST /bookings/:id/charges/:chargeId/void` (motivo de 3 a 300 caracteres). */
export const voidChargeInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Escribe el motivo (mínimo 3 caracteres)")
    .max(300, "Máximo 300 caracteres"),
});

export type BookingResolutionInput = z.input<typeof bookingResolutionInputSchema>;
export type BookingFinancialSummaryOutput = z.output<typeof bookingFinancialSummaryOutputSchema>;
export type BookingResolutionOutput = z.output<typeof bookingResolutionOutputSchema>;
export type PromoteTitularOutput = z.output<typeof promoteTitularOutputSchema>;
export type VoidChargeInput = z.input<typeof voidChargeInputSchema>;
