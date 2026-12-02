/**
 * Enums de dominio compartidos por todo el frontend.
 *
 * Fuente de verdad: `tripagent-api/src/db/schema.ts`. Si el backend agrega o renombra
 * un valor, actualízalo aquí y todos los schemas Zod y tipos que dependen de estas
 * tuplas quedarán alineados.
 */

// Monedas soportadas (enum `currency` de la API)
export const CURRENCIES = ["MXN", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Acceso por nombre: `currency === CURRENCY.USD`. */
export const CURRENCY = {
  MXN: "MXN",
  USD: "USD",
} as const satisfies Record<string, Currency>;

/** Moneda que se asume cuando un tour o pago no especifica una. */
export const DEFAULT_CURRENCY: Currency = CURRENCY.MXN;

// Métodos de pago (enum `payment_method` de la API)
export const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Acceso por nombre: `method === PAYMENT_METHOD.CASH`. */
export const PAYMENT_METHOD = {
  CASH: "CASH",
  TRANSFER: "TRANSFER",
  CARD: "CARD",
  OTHER: "OTHER",
} as const satisfies Record<string, PaymentMethod>;

/** Estado del formulario de registro de un pasajero en el Centro de Control (lo calcula la API). */
export const FORM_STATUSES = ["COMPLETED", "PENDING"] as const;
export type FormStatus = (typeof FORM_STATUSES)[number];

/** Acceso por nombre: `formStatus === FORM_STATUS.COMPLETED`. */
export const FORM_STATUS = {
  COMPLETED: "COMPLETED",
  PENDING: "PENDING",
} as const satisfies Record<string, FormStatus>;

/**
 * Tipo de movimiento del libro de pagos (enum `payment_type` de la API). `VOID` es el contra-asiento
 * de un abono anulado (`voidedPaymentId`); el operador solo captura `PAYMENT` y `REFUND`.
 */
export const PAYMENT_TYPES = ["PAYMENT", "REFUND", "VOID"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

/** Acceso por nombre: `payment.type === PAYMENT_TYPE.REFUND`. */
export const PAYMENT_TYPE = {
  PAYMENT: "PAYMENT",
  REFUND: "REFUND",
  VOID: "VOID",
} as const satisfies Record<string, PaymentType>;

/** Cargos de la reserva distintos al precio de los lugares (enum `booking_charge_type` de la API). */
export const BOOKING_CHARGE_TYPES = ["CANCELLATION_RETENTION"] as const;
export type BookingChargeType = (typeof BOOKING_CHARGE_TYPES)[number];

/** Acceso por nombre: `charge.type === BOOKING_CHARGE_TYPE.CANCELLATION_RETENTION`. */
export const BOOKING_CHARGE_TYPE = {
  CANCELLATION_RETENTION: "CANCELLATION_RETENTION",
} as const satisfies Record<string, BookingChargeType>;

/**
 * Qué se hace con el dinero disponible al cancelar lugares (baja de acompañante o cancelación total;
 * `CANCELLATION_RESOLUTION_TYPES` de la API). Es el preset elegido en el modal; los montos de
 * retención y devolución son combinables.
 */
export const CANCELLATION_RESOLUTION_TYPES = [
  "TRANSFER_TO_BOOKING",
  "RETAIN_PENALTY",
  "REFUND",
] as const;
export type CancellationResolutionType = (typeof CANCELLATION_RESOLUTION_TYPES)[number];

/** Acceso por nombre: `resolutionType === CANCELLATION_RESOLUTION_TYPE.REFUND`. */
export const CANCELLATION_RESOLUTION_TYPE = {
  TRANSFER_TO_BOOKING: "TRANSFER_TO_BOOKING",
  RETAIN_PENALTY: "RETAIN_PENALTY",
  REFUND: "REFUND",
} as const satisfies Record<string, CancellationResolutionType>;

/**
 * Estado de pago de una reserva (enum `payment_status` de la API). `paymentStatusSchema` del
 * dashboard usa estos mismos valores (OBS-017, alineado el 2026-11-17).
 */
export const PAYMENT_STATUSES = ["PENDING", "PARTIAL", "PAID", "REFUNDED"] as const;
export type BookingPaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Acceso por nombre: `paymentStatus === PAYMENT_STATUS.PAID`. */
export const PAYMENT_STATUS = {
  PENDING: "PENDING",
  PARTIAL: "PARTIAL",
  PAID: "PAID",
  REFUNDED: "REFUNDED",
} as const satisfies Record<string, BookingPaymentStatus>;

// Tipo de pasajero (enum `passenger_type` de la API).
export const PASSENGER_TYPES = ["ADULT", "CHILD"] as const;
export type PassengerType = (typeof PASSENGER_TYPES)[number];

/** Acceso por nombre: `passengerType === PASSENGER_TYPE.CHILD`. */
export const PASSENGER_TYPE = {
  ADULT: "ADULT",
  CHILD: "CHILD",
} as const satisfies Record<string, PassengerType>;

// Estado de un pasajero dentro de la reserva (enum `passenger_status` de la API)
export const PASSENGER_STATUSES = ["ACTIVE", "CANCELLED"] as const;
export type PassengerStatus = (typeof PASSENGER_STATUSES)[number];

/** Acceso por nombre: `status === PASSENGER_STATUS.CANCELLED`. */
export const PASSENGER_STATUS = {
  ACTIVE: "ACTIVE",
  CANCELLED: "CANCELLED",
} as const satisfies Record<string, PassengerStatus>;

// Estado de una reserva (enum `booking_status` de la API, `tripagent-api/src/db/schema.ts`).
export const BOOKING_STATUSES = [
  "AWAITING_REGISTRATION",
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Acceso por nombre: `status === BOOKING_STATUS.CANCELLED`. */
export const BOOKING_STATUS = {
  AWAITING_REGISTRATION: "AWAITING_REGISTRATION",
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  CANCELLED: "CANCELLED",
} as const satisfies Record<string, BookingStatus>;

// Tipo de destino del tour (`tours.destinationType`). Lo usan tours (formulario, filtros) y
// viajeros (historial); antes vivía en `features/tours/schemas/tour.schema.ts`.
export const DESTINATION_TYPES = ["NATIONAL", "INTERNATIONAL"] as const;
export type DestinationType = (typeof DESTINATION_TYPES)[number];

/** Acceso por nombre: `type === DESTINATION_TYPE.INTERNATIONAL`. */
export const DESTINATION_TYPE = {
  NATIONAL: "NATIONAL",
  INTERNATIONAL: "INTERNATIONAL",
} as const satisfies Record<string, DestinationType>;

/** Modalidad del tour (`tours.transportModality`): `modality === TOUR_MODALITY.INDEPENDENT_ACCESS`. */
export const TOUR_MODALITY = {
  TRANSPORT_INCLUDED: "TRANSPORT_INCLUDED",
  INDEPENDENT_ACCESS: "INDEPENDENT_ACCESS",
} as const;

// Rol de un pasajero dentro de su reserva. No es un enum de BD (allí es el booleano
// `booking_passengers.isTitular`): es parte del contrato de la API (Centro de Control y
// transferencia). Espejo de `tripagent-api/src/shared/constants/domain.constants.ts`.
export const PASSENGER_ROLES = ["TITULAR", "COMPANION"] as const;
export type PassengerRole = (typeof PASSENGER_ROLES)[number];

/** Acceso por nombre para comparar sin escribir el texto: `role === PASSENGER_ROLE.TITULAR`. */
export const PASSENGER_ROLE = {
  TITULAR: "TITULAR",
  COMPANION: "COMPANION",
} as const satisfies Record<PassengerRole, PassengerRole>;

// Estado de la suscripción de la agencia (enum `subscription_status` de la API).
// `cancel_scheduled`: baja programada; acceso completo hasta la fecha de corte y luego Solo Lectura.
export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "cancel_scheduled",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Acceso por nombre: `status === SUBSCRIPTION_STATUS.TRIALING`. */
export const SUBSCRIPTION_STATUS = {
  TRIALING: "trialing",
  ACTIVE: "active",
  PAST_DUE: "past_due",
  CANCELED: "canceled",
  CANCEL_SCHEDULED: "cancel_scheduled",
} as const satisfies Record<string, SubscriptionStatus>;

/** Motivos de baja de la suscripción (espejo de la API: `POST /agencies/subscription/cancel`). */
export const SUBSCRIPTION_CANCELLATION_REASONS = [
  "LOW_SEASON",
  "PRICE",
  "MISSING_FEATURES",
  "OTHER",
] as const;
export type SubscriptionCancellationReason = (typeof SUBSCRIPTION_CANCELLATION_REASONS)[number];

export const SUBSCRIPTION_CANCELLATION_REASON_DICT: Record<SubscriptionCancellationReason, string> =
  {
    LOW_SEASON: "Temporada baja / No tengo tours ahorita",
    PRICE: "Precio",
    MISSING_FEATURES: "Le faltan funciones",
    OTHER: "Otro",
  };

/** Comentario opcional de la baja (mismo tope que la API). */
export const SUBSCRIPTION_CANCELLATION_COMMENT_MAX = 500;

// Rol del usuario de la agencia (enum `agency_roles` de la API; viaja en `GET /auth/me`).
export const AGENCY_ROLES = ["ADMIN", "SALES", "GUIDE"] as const;
export type AgencyRole = (typeof AGENCY_ROLES)[number];

/** Acceso por nombre: `session.role === AGENCY_ROLE.ADMIN`. */
export const AGENCY_ROLE = {
  ADMIN: "ADMIN",
  SALES: "SALES",
  GUIDE: "GUIDE",
} as const satisfies Record<AgencyRole, AgencyRole>;

/**
 * Estado temporal del tour (`temporalStatus` del listado de tours), calculado por la API con la hora
 * de CDMX. "EN CURSO" lleva espacio, no guion bajo. Espejo de `TOUR_TEMPORAL_STATUS` en
 * `tripagent-api/src/shared/constants/domain.constants.ts`.
 */
export const TOUR_TEMPORAL_STATUSES = ["PRÓXIMO", "EN CURSO", "FINALIZADO", "CANCELADO"] as const;
export type TourTemporalStatus = (typeof TOUR_TEMPORAL_STATUSES)[number];

/** Acceso por nombre: `status === TOUR_TEMPORAL_STATUS.IN_PROGRESS`. */
export const TOUR_TEMPORAL_STATUS = {
  UPCOMING: "PRÓXIMO",
  IN_PROGRESS: "EN CURSO",
  FINISHED: "FINALIZADO",
  CANCELLED: "CANCELADO",
} as const satisfies Record<string, TourTemporalStatus>;

/**
 * Máximo de caracteres de un bloque de políticas (agencia o tour) que se imprime en el estado de
 * cuenta PDF. Espejo de `POLICIES_MAX_LENGTH` en `tripagent-api/src/shared/schemas/policies.schema.ts`.
 */
export const POLICIES_MAX_LENGTH = 5000;

/**
 * Máximo de cuentas bancarias por agencia (Configuración → Agencia). Espejo de
 * `AGENCY_BANK_ACCOUNTS_MAX` en `tripagent-api/src/shared/constants/domain.constants.ts`.
 */
export const AGENCY_BANK_ACCOUNTS_MAX = 2;

/**
 * Motivo de cancelación de un tour por la agencia (decisión del PM, 2026-11-14): lista fija. Espejo
 * de `TOUR_CANCELLATION_REASONS` en `tripagent-api/src/shared/constants/domain.constants.ts`. Las
 * etiquetas viven en `TOUR_CANCELLATION_REASON_DICT`.
 */
export const TOUR_CANCELLATION_REASONS = ["WEATHER", "SECURITY", "LOW_SALES", "OTHER"] as const;
export type TourCancellationReason = (typeof TOUR_CANCELLATION_REASONS)[number];

/** Máximo de la nota interna de cancelación (espejo de la API). */
export const TOUR_CANCELLATION_NOTE_MAX_LENGTH = 200;

/** Estado de la devolución de una reserva cancelada (`summarizeRefunds` de la API). */
export const REFUND_STATUSES = ["NONE", "PENDING", "COMPLETED"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/** Acceso por nombre: `refundStatus === REFUND_STATUS.PENDING`. */
export const REFUND_STATUS = {
  NONE: "NONE",
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
} as const satisfies Record<string, RefundStatus>;

// Código de un 409 de la API (espejo de `CONFLICT_CODES` en `tripagent-api`): la pantalla decide qué
// mostrar con el código, nunca con el texto del mensaje (folleto "Iniciar Reserva", 2026-11-18).
export const CONFLICT_CODES = [
  "CAPACITY_EXCEEDED",
  "BOOKINGS_CLOSED",
  "ALREADY_BOOKED",
  "STAFF_ALLOCATIONS_EXCEED_CAPACITY",
  "VEHICLE_CAPACITY_INSUFFICIENT",
  "MAX_CAPACITY_EXCEEDS_VEHICLE",
  "SEAT_ALREADY_OCCUPIED",
  "SEAT_BLOCKED_FOR_STAFF",
] as const;
export type ConflictCode = (typeof CONFLICT_CODES)[number];

/** Acceso por nombre: `error.code === CONFLICT_CODE.CAPACITY_EXCEEDED`. */
export const CONFLICT_CODE = {
  /** No alcanzan los lugares; el error trae `availableSeats`. */
  CAPACITY_EXCEEDED: "CAPACITY_EXCEEDED",
  /** El tour ya no recibe reservas en línea (ya salió o la agencia las pausó). */
  BOOKINGS_CLOSED: "BOOKINGS_CLOSED",
  /** El WhatsApp ya tiene una reserva activa en el tour. */
  ALREADY_BOOKED: "ALREADY_BOOKED",
  /**
   * `PATCH /tours/:id`: el nuevo `staffCapacity` queda debajo de los asientos de staff del croquis
   * y/o de las camas de staff de algún hotel; el error trae `requestedStaffCapacity`, `seats` y
   * `hotels` (ver `StaffAllocationsConflict`). Se libera todo con `releaseStaffSeats` y
   * `releaseStaffLodgingSlots` en el mismo guardado.
   */
  STAFF_ALLOCATIONS_EXCEED_CAPACITY: "STAFF_ALLOCATIONS_EXCEED_CAPACITY",
  /**
   * `PATCH /tours/:id/vehicle` (o `PATCH /tours/:id` al subir el staff): la unidad no alcanza para los
   * lugares ocupados + el staff; el error trae `passengerSeats`, `occupiedSeats`, `staffCapacity` y
   * `requiredSeats` (candado de capacidad tour ↔ vehículo, 2026-11-29).
   */
  VEHICLE_CAPACITY_INSUFFICIENT: "VEHICLE_CAPACITY_INSUFFICIENT",
  /**
   * `PATCH /tours/:id`: la nueva `maxCapacity` supera los asientos de la unidad asignada; el error
   * trae `passengerSeats` y `requestedMaxCapacity`.
   */
  MAX_CAPACITY_EXCEEDS_VEHICLE: "MAX_CAPACITY_EXCEEDS_VEHICLE",
  /**
   * `PATCH /seats/:tourId/seats/:seatLabel` sin `force`: otro pasajero ya tiene el asiento; el error
   * trae `occupantName` (OBS-039).
   */
  SEAT_ALREADY_OCCUPIED: "SEAT_ALREADY_OCCUPIED",
  /** Mismo endpoint sin `force`: el asiento está bloqueado para staff (OBS-039). */
  SEAT_BLOCKED_FOR_STAFF: "SEAT_BLOCKED_FOR_STAFF",
} as const satisfies Record<string, ConflictCode>;

// Verificación del titular en el Magic Link (espejo de la API): códigos de error y header del token.
export const HOLDER_ERROR_CODES = [
  "HOLDER_MISMATCH",
  "HOLDER_TOKEN_INVALID",
  "HOLDER_PHONE_MISMATCH",
  "REGISTRATION_CLOSED",
] as const;
export type HolderErrorCode = (typeof HOLDER_ERROR_CODES)[number];

/** Acceso por nombre: `error.code === HOLDER_ERROR_CODE.HOLDER_TOKEN_INVALID`. */
export const HOLDER_ERROR_CODE = {
  /** 401 de `verify-holder`: el WhatsApp no es el del titular. */
  HOLDER_MISMATCH: "HOLDER_MISMATCH",
  /** 401 de `lookup-traveler` y del registro: falta el `X-Holder-Token` o venció. */
  HOLDER_TOKEN_INVALID: "HOLDER_TOKEN_INVALID",
  /** 403 del registro: el WhatsApp del titular enviado no es el verificado. */
  HOLDER_PHONE_MISMATCH: "HOLDER_PHONE_MISMATCH",
  /** 409 de `verify-holder`: la reserva ya no espera registro. */
  REGISTRATION_CLOSED: "REGISTRATION_CLOSED",
} as const satisfies Record<string, HolderErrorCode>;

/** Header con el que viaja el `holderAccessToken` (búsqueda de viajeros y registro). */
export const HOLDER_TOKEN_HEADER = "X-Holder-Token";

// Tipo de notificación in-app (2026-11-22). Espejo de `NOTIFICATION_TYPES` en `tripagent-api`.
// Solo las generan acciones públicas del viajero: pre-reserva del folleto y registro del Magic Link.
export const NOTIFICATION_TYPES = ["PRE_BOOKING", "BOOKING_COMPLETED"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Acceso por nombre: `notification.type === NOTIFICATION_TYPE.PRE_BOOKING`. */
export const NOTIFICATION_TYPE = {
  PRE_BOOKING: "PRE_BOOKING",
  BOOKING_COMPLETED: "BOOKING_COMPLETED",
} as const satisfies Record<NotificationType, NotificationType>;

/**
 * Plan único del MVP: precio mensual en MXN y días de prueba. Espejo de `SUBSCRIPTION_PLAN` de la
 * API (`shared/utils/subscription.util.ts`). Lo usan las páginas públicas (/registro, /terminos),
 * que no pueden leer `GET /agencies/subscription`; el panel usa el `priceMxn` que envía la API.
 */
export const SUBSCRIPTION_PLAN = {
  priceMxn: 999,
  trialDaysTotal: 30,
} as const;

// Camas por habitación (espejo de la API, que valida): la capacidad es 2 por matrimonial + 1 por individual.
export const LODGING_BED_LIMITS = { matrimonialMax: 2, singleMax: 4, capacityMax: 6 } as const;

/** Límites del contrato de `POST /lodging/:tourId/rooms`. */
export const LODGING_LIMITS = {
  hotelNameMax: 120,
  quantityMax: 50,
  totalRoomsMax: 200,
  roomConfigsMax: 20,
  hotelNotesMax: 160,
} as const;

/** Lugares por habitación: `slotIndex` va de 1 a la capacidad (máximo 6). */
export const LODGING_SLOT_INDEX = { first: 1, max: LODGING_BED_LIMITS.capacityMax } as const;
/** Largo máximo del número de cuarto que captura el operador. */
export const LODGING_ROOM_NUMBER_MAX = 10;
