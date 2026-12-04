import { z } from "zod";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/shared/constants/domain.constants";

export const publicTourOutputSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Texto libre del operador (itinerario e inclusiones); la API envía `null` si está vacío (OBS-016). */
  description: z.string().nullable().optional(),
  currency: z.enum(CURRENCIES).default(DEFAULT_CURRENCY),
  transportModality: z.string(),
  depositPerPerson: z.number(),
  price: z.string().or(z.number()),
  departureDateTime: z.string(),
  returnDate: z.string().nullable(),
  brochureUrl: z.string().nullable(),
  boardingPoints: z.array(
    z.object({
      id: z.string(),
      location: z.string(),
      time: z.string(),
    }),
  ),
  agency: z.object({
    name: z.string(),
    phone: z.string().nullable(),
    /** URL del logotipo (Cloudflare R2, o `/uploads/logos/…` en registros anteriores) o null. */
    logoPath: z.string().nullable().optional(),
    /** Domicilio de la agencia (aviso de privacidad simplificado de la pre-reserva). */
    address: z.string().nullable().optional(),
  }),
  // Ocupación en vivo calculada por la API (misma regla que el Centro de Control).
  availability: z.object({
    sellableCapacity: z.number(),
    occupiedSeats: z.number(),
    availableSeats: z.number(),
    isBookable: z.boolean(),
    // El tour ya salió (EN CURSO o FINALIZADO): reservas cerradas, el folleto dice "Finalizado".
    hasDeparted: z.boolean(),
    // Falso si la agencia está en Modo Solo Lectura por su suscripción (2026-11-18): el folleto se
    // ve, pero no recibe pre-reservas. Opcional por compatibilidad con una API anterior.
    acceptsOnlineBookings: z.boolean().optional(),
  }),
});

export type PublicTourOutput = z.infer<typeof publicTourOutputSchema>;
