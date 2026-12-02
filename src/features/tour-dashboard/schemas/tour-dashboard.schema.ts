import { z } from "zod";
import {
  layoutMapSchema,
  vehicleCapacityOutputSchema,
} from "@/features/vehicles/schemas/vehicle.schema";
import type { PassengerRole } from "@/shared/constants/domain.constants";
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  PASSENGER_ROLE,
  PASSENGER_ROLES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_TYPES,
  FORM_STATUSES,
  REFUND_STATUSES,
  TOUR_CANCELLATION_REASONS,
  TOUR_TEMPORAL_STATUS,
  TOUR_TEMPORAL_STATUSES,
} from "@/shared/constants/domain.constants";

export const currencySchema = z.enum(CURRENCIES);
export const formStatusSchema = z.enum(FORM_STATUSES);
// Estado de pago de la reserva: los mismos cuatro valores del enum `payment_status` de la API
// (OBS-017, 2026-11-17; antes declaraba `ADVANCE` y `PENDING_VALIDATION`, que la API nunca envía).
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);
export const passengerRoleSchema = z.enum(PASSENGER_ROLES);
// Los mismos cuatro estados que el catálogo (regla 9; decisión del PM, 2026-11-14). Antes este
// schema esperaba "ACTIVO", que la API nunca envía.
export const temporalStatusSchema = z.enum(TOUR_TEMPORAL_STATUSES);
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
// VOID = contra-asiento de un abono anulado (`voidedPaymentId` apunta al abono).
export const paymentTypeSchema = z.enum(PAYMENT_TYPES);

/** Punto de abordaje configurado en el tour, resuelto por la API (regla del manifiesto). */
export const boardingPointDetailsSchema = z
  .object({ location: z.string(), time: z.string() })
  .nullable()
  .optional();

export const paymentRecordSchema = z.object({
  id: z.uuid(),
  amount: z.number(),
  method: paymentMethodSchema,
  type: paymentTypeSchema,
  createdAt: z.iso.datetime(),
  referenceInfo: z.string().nullable().optional(),
  registeredBy: z.string().nullable().optional(),
  amountUSD: z.number().nullable(),
  amountMXN: z.number().nullable(),
  exchangeRate: z.number().nullable().optional(),
  /** Solo en `type: VOID`: el abono que anula. */
  voidedPaymentId: z.string().nullable().optional(),
});

/** Cargo de la reserva (retención por cancelación); `voidedAt` no nulo = anulado. */
export const bookingChargeSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  amount: z.number(),
  /** Equivalente en pesos (tours USD). */
  mxnEquivalent: z.number().nullable().optional(),
  reason: z.string().nullable().optional(),
  /** Pasajero dado de baja que originó el cargo (solo lo ve el operador). */
  passengerName: z.string().nullable().optional(),
  createdAt: z.string(),
  createdBy: z.string().nullable().optional(),
  voidedAt: z.string().nullable().optional(),
});

/**
 * Libro contable de la reserva (lo calcula la API): obligación = lugares × precio pactado + cargos
 * vigentes; pagado neto = abonos vigentes − devoluciones; `balance` < 0 = saldo a favor.
 */
export const bookingLedgerSchema = z.object({
  seats: z.number(),
  unitPrice: z.number(),
  baseActive: z.number(),
  charges: z.array(bookingChargeSchema).default([]),
  chargesTotal: z.number(),
  totalObligation: z.number(),
  netPaid: z.number(),
  balance: z.number(),
  refundableSurplus: z.number(),
});

export const companionSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  role: z.literal(PASSENGER_ROLE.COMPANION),
  fullName: z.string(),
  whatsapp: z.string(),

  formStatus: formStatusSchema,
  seatLabel: z.string().nullable(),
  boardingPoint: z.string().nullable(),
  boardingPointDetails: boardingPointDetailsSchema,
  /** CHILD o menor de 18 hoy (lo calcula la API); no puede ser titular. Opcional: API anterior. */
  isMinor: z.boolean().optional(),
});

export const titularSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  role: z.literal(PASSENGER_ROLE.TITULAR),
  fullName: z.string(),
  whatsapp: z.string(),
  groupSize: z.number().min(1),
  unitPrice: z.number(),
  bookingStatus: z.enum(["AWAITING_REGISTRATION", "PENDING", "CONFIRMED", "CANCELLED"]),
  requiredDeposit: z.number(),
  hasSeatRight: z.boolean(),
  /** Fecha del apartado (ISO): antigüedad "Apartado hace N h sin pago" (regla 13). */
  bookedAt: z.string(),

  formStatus: formStatusSchema,
  seatLabel: z.string().nullable(),
  boardingPoint: z.string().nullable(),
  boardingPointDetails: boardingPointDetailsSchema,
  magicToken: z.string().nullable(),

  paymentStatus: paymentStatusSchema,
  paidAmount: z.number(),
  balance: z.number(),
  /** Cargos vigentes (= `ledger.chargesTotal`) y saldo a favor del titular; los calcula la API. */
  retainedPenaltyTotal: z.number().optional(),
  refundableSurplus: z.number().optional(),
  /** Libro contable de la reserva (opcional en respuestas anteriores). */
  ledger: bookingLedgerSchema.optional(),
  equivalentMXN: z.number().nullable().optional(),

  payments: z.array(paymentRecordSchema).default([]),
  companions: z.array(companionSchema).default([]),
});

export const tourMetricsSchema = z.object({
  occupancy: z.object({
    max: z.number(),
    current: z.number(),
  }),
  revenue: z.object({
    projected: z.number(),
    collected: z.number(),
  }),
  pendingValidations: z.number(),
  logistics: z.object({
    total: z.number(),
    assigned: z.number(),
    unassigned: z.number(),
  }),
  /** Corte de caja del tour: obligaciones (lugares, retenciones) separadas de la caja. */
  cashSummary: z
    .object({
      seatObligations: z.number(),
      retentionCharges: z.number(),
      paymentsIn: z.number(),
      refundsOut: z.number(),
      netCollected: z.number(),
      /** Equivalentes en pesos (solo tours USD). */
      mxn: z
        .object({
          retentionCharges: z.number(),
          paymentsIn: z.number(),
          refundsOut: z.number(),
          netCollected: z.number(),
        })
        .nullable(),
    })
    .optional(),
});

// Unidad de la agencia (`vehicle` del dashboard). `templateId` = plantilla del catálogo.
export const vehicleOutputSchema = z.object({
  id: z.uuid(),
  templateId: z.string(),
  name: z.string(),
  layoutMap: layoutMapSchema,
  capacity: vehicleCapacityOutputSchema,
});

/**
 * Cancelación del tour por la agencia (decisión del PM, 2026-11-14). `note` es interna: solo la ve
 * el operador. Null = el tour no está cancelado.
 */
export const tourCancellationSchema = z.object({
  cancelledAt: z.string(),
  reason: z.enum(TOUR_CANCELLATION_REASONS),
  note: z.string().nullable(),
});

/**
 * Reserva cancelada con dinero abonado (sección "Reembolsos" del Centro de Control). Los montos los
 * calcula la API (`summarizeRefunds`): el front no recalcula el saldo a reembolsar.
 */
export const refundRowSchema = z.object({
  bookingId: z.uuid(),
  travelerId: z.uuid(),
  fullName: z.string(),
  whatsapp: z.string(),
  groupSize: z.number(),
  /** Lo que el cliente abonó (sin abonos anulados). */
  paidAmount: z.number(),
  /** Penalización retenida ($0 cuando cancela la agencia). */
  retainedAmount: z.number(),
  refundedAmount: z.number(),
  refundableAmount: z.number(),
  refundStatus: z.enum(REFUND_STATUSES),
  payments: z.array(paymentRecordSchema).default([]),
});

/** Enlace de lista de abordaje para el coordinador (staff) del tour, con su PIN; `null` si no hay uno activo. */
export const staffShareLinkSchema = z.object({
  token: z.string(),
  /** PIN de 4 dígitos; `null` en enlaces anteriores al PIN (hay que regenerarlos). */
  pin: z.string().nullable().default(null),
  expiresAt: z.string(),
  isExpired: z.boolean().default(false),
});

export const tourDashboardOutputSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  currency: currencySchema.default(DEFAULT_CURRENCY),
  departureDateTime: z.iso.datetime(),
  /** Fecha de regreso (`YYYY-MM-DD`), nula si el tour no la tiene. */
  returnDate: z.string().nullable().optional(),
  /** Instrucciones Post-Pago (logística) del tour, para el estado de cuenta PDF. */
  postPaymentInstructions: z.string().nullable().optional(),
  temporalStatus: temporalStatusSchema.default(TOUR_TEMPORAL_STATUS.UPCOMING),
  requiresSeats: z.boolean().default(true),
  metrics: tourMetricsSchema,
  vehicle: vehicleOutputSchema.nullable().optional(),
  // Lugares de staff del tour: tope de asientos que se pueden bloquear en el croquis.
  staffCapacity: z.number().default(0),
  /** Capacidad total guardada del tour (vendible + staff); respuestas anteriores no la traen. */
  maxCapacity: z.number().optional(),
  travelers: z.array(titularSchema),
  /**
   * Reservas canceladas por el cliente (mismo formato, `bookingStatus: CANCELLED`): filtro
   * "Canceladas" del Centro de Control, solo para consultar y anular abonos mal capturados
   * (2026-11-17). Vacío si la agencia canceló el tour: esas van en `refunds`.
   */
  cancelledTravelers: z.array(titularSchema).default([]),
  cancellation: tourCancellationSchema.nullable().default(null),
  refunds: z.array(refundRowSchema).default([]),
  /** Enlace para staff (`POST /tours/:id/staff-share`); ausente en respuestas anteriores. */
  staffShare: staffShareLinkSchema.nullable().optional(),
});

export type { FormStatus } from "@/shared/constants/domain.constants";
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type PaymentRecordOutput = z.infer<typeof paymentRecordSchema>;
export type BookingChargeOutput = z.infer<typeof bookingChargeSchema>;
export type BookingLedgerOutput = z.infer<typeof bookingLedgerSchema>;
export type CashSummaryOutput = NonNullable<z.infer<typeof tourMetricsSchema>["cashSummary"]>;
export type CompanionOutput = z.infer<typeof companionSchema>;
export type TitularRowOutput = z.infer<typeof titularSchema>;
export type TourMetrics = z.infer<typeof tourMetricsSchema>;
export type VehicleOutput = z.infer<typeof vehicleOutputSchema>;
export type TourDashboardOutput = z.infer<typeof tourDashboardOutputSchema>;
export type TourCancellationOutput = z.infer<typeof tourCancellationSchema>;
export type StaffShareLinkOutput = z.infer<typeof staffShareLinkSchema>;
export type RefundRowOutput = z.infer<typeof refundRowSchema>;

/**
 * Vista aplanada (titulares + acompañantes) de los pasajeros con derecho a asiento.
 * La arma `TourDashboardView` a partir de `travelers`; no es un contrato de la API.
 */
export interface FlattenedPassenger {
  id: string;
  fullName: string;
  bookingId: string;
  seatNumber: string | null;
  role: PassengerRole;
  paxCount: number;
}
