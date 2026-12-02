import { z } from "zod";
import {
  CURRENCIES,
  CURRENCY,
  PASSENGER_TYPE,
  PASSENGER_TYPES,
} from "@/shared/constants/domain.constants";
import { boardingRoomSchema } from "@/features/boarding/schemas/boarding.schema";
import {
  layoutMapSchema,
  vehicleCapacityOutputSchema,
} from "@/features/vehicles/schemas/vehicle.schema";

/** Estatus del derecho a asiento que calcula la API (no son montos: solo "anticipo cubierto o no"). */
export const STAFF_SEAT_RIGHT_STATUSES = ["CONFIRMED", "PENDING_DEPOSIT"] as const;
export type StaffSeatRightStatus = (typeof STAFF_SEAT_RIGHT_STATUSES)[number];
export const STAFF_SEAT_RIGHT_STATUS = {
  CONFIRMED: "CONFIRMED",
  PENDING_DEPOSIT: "PENDING_DEPOSIT",
} as const satisfies Record<string, StaffSeatRightStatus>;

/**
 * Respuestas (ya sin el sobre `data`) de `GET /public/staff-share/:token`. Tolerantes: un dato raro
 * de presentación no tumba la vista. Los campos que la API nunca promete (precios, abonos, correos,
 * contactos de emergencia, ids) quedan fuera del schema, así que Zod los descarta aunque llegaran.
 * Con PIN verificado la API suma teléfono propio y del titular, `groupKey`, moneda y saldo de la reserva.
 */
export const staffSharePointSchema = z.object({
  code: z.string(),
  location: z.string().catch(""),
  time: z.string().catch(""),
});

export const staffSharePassengerSchema = z.object({
  seatLabel: z.string().nullable().catch(null),
  fullName: z.string().catch("Pasajero"),
  passengerType: z.enum(PASSENGER_TYPES).catch(PASSENGER_TYPE.ADULT),
  isTitular: z.boolean().catch(false),
  boardingPointCode: z.string().nullable().catch(null),
  seatRightStatus: z.enum(STAFF_SEAT_RIGHT_STATUSES).catch(STAFF_SEAT_RIGHT_STATUS.PENDING_DEPOSIT),
  // Pase de lista (RB-MAN-002): clave opaca del enlace (sin ids internos), titular, habitaciones y
  // hora de abordaje (`null` = aún no sube).
  boardingKey: z.string().catch(""),
  holderName: z.string().catch(""),
  rooms: z.array(boardingRoomSchema).catch([]),
  boardedAt: z.string().nullable().catch(null),
  /** Niño o menor de 18 (lo calcula la API; la fecha de nacimiento no se publica). */
  isMinor: z.boolean().catch(false),
  /** WhatsApp del pasajero (E.164); `null` sin número (menores, acompañantes sin celular). */
  phone: z.string().nullable().catch(null),
  /** WhatsApp del titular de su reserva (E.164): a quién llamar si el pasajero no tiene número. */
  holderPhone: z.string().nullable().catch(null),
  /** Identificador opaco por reserva: agrupa al titular con sus acompañantes. */
  groupKey: z.string().catch(""),
  currency: z.enum(CURRENCIES).catch(CURRENCY.MXN),
  /** Saldo pendiente de la reserva (`max(0, total − pagado)`), el mismo para todo el grupo. */
  bookingBalance: z.number().catch(0),
});

const staffShareTourSchema = z.object({
  title: z.string(),
  departureDate: z.string(),
  returnDate: z.string().nullable().catch(null),
  temporalStatus: z.string().catch(""),
});

const staffShareAgencySchema = z.object({
  name: z.string(),
  logoPath: z.string().nullable().catch(null),
});

/** Sin `X-Staff-Token` el enlace solo entrega la puerta del PIN: sin pasajeros ni croquis. */
export const staffShareGateSchema = z.object({
  requiresPin: z.literal(true),
  tour: staffShareTourSchema,
  agency: staffShareAgencySchema,
  expiresAt: z.string().catch(""),
});

export const staffShareOutputSchema = z.object({
  tour: staffShareTourSchema,
  agency: staffShareAgencySchema,
  expiresAt: z.string().catch(""),
  // Un croquis ilegible se trata como "sin vehículo": la lista sigue funcionando.
  vehicle: z
    .object({
      name: z.string().catch(""),
      layoutMap: layoutMapSchema,
      capacity: vehicleCapacityOutputSchema.optional().catch(undefined),
    })
    .nullable()
    .catch(null),
  blockedSeats: z.array(z.string()).catch([]),
  boardingPoints: z.array(staffSharePointSchema).catch([]),
  /** Lo decide la API: tour PRÓXIMO o EN CURSO y agencia fuera del Modo Solo Lectura. */
  canMarkBoarding: z.boolean().catch(false),
  /** Algún pasajero es menor: aviso del Art. 58, fr. X Ter, LGT. */
  hasMinors: z.boolean().catch(false),
  passengers: z.array(staffSharePassengerSchema).catch([]),
});

/** `POST …/verify-pin` → acceso sin estado de 48 h ligado al enlace y al PIN vigentes. */
export const staffPinVerificationSchema = z.object({
  staffAccessToken: z.string().min(1),
  expiresAt: z.string(),
});

export const verifyStaffPinInputSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "El PIN tiene 4 dígitos"),
});

export type StaffShareOutput = z.infer<typeof staffShareOutputSchema>;
export type StaffShareGateOutput = z.infer<typeof staffShareGateSchema>;
export type StaffPinVerificationOutput = z.infer<typeof staffPinVerificationSchema>;
export type VerifyStaffPinInput = z.infer<typeof verifyStaffPinInputSchema>;
export type StaffSharePointOutput = z.infer<typeof staffSharePointSchema>;
export type StaffSharePassengerOutput = z.infer<typeof staffSharePassengerSchema>;

/** Respuesta de `POST /tours/:id/staff-share` (crea o regenera; `pin` de 4 dígitos). */
export type StaffShareGenerateOutput = { token: string; pin: string | null; expiresAt: string };
