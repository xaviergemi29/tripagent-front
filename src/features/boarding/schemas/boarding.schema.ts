import { z } from "zod";

/**
 * Habitación de un pasajero en el pase de lista del enlace de staff (RB-MAN-002): sin ids internos
 * (la vista pública `GET /public/staff-share/:token` no los publica). Tolerante: un dato raro de
 * presentación no tumba la lista.
 */
export const boardingRoomSchema = z.object({
  hotelName: z.string().catch(""),
  roomNumber: z.string().nullable().catch(null),
  matrimonialBeds: z.number().int().min(0).catch(0),
  singleBeds: z.number().int().min(0).catch(0),
  /** Posición entre las habitaciones del hotel con las mismas camas. */
  typeIndex: z.number().catch(1),
});

export type BoardingRoomOutput = z.infer<typeof boardingRoomSchema>;
