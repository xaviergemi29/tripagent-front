import type { TourCancellationReason } from "@/shared/constants/domain.constants";
import type {
  AgencyRole,
  BookingChargeType,
  BookingPaymentStatus,
  CancellationResolutionType,
  FormStatus,
  PassengerRole,
  PaymentMethod,
} from "@/shared/constants/domain.constants";

// Interfaz genérica para estandarizar todos los badges de la UI
export interface UIStateConfig {
  label: string;
  style: string;
}

// 1. Diccionario de Estados de Pago (Alineado con DB: PENDING, PARTIAL, PAID, REFUNDED)
export const PAYMENT_STATUS_DICT: Record<BookingPaymentStatus, UIStateConfig> = {
  PAID: {
    label: "Liquidado",
    style: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  PARTIAL: {
    label: "Abono Parcial", // Resolviendo el punto 1
    style: "bg-blue-100 text-blue-800 border-blue-200",
  },
  PENDING: {
    label: "Sin Pago",
    style: "bg-slate-100 text-slate-600 border-slate-200",
  },
  REFUNDED: {
    label: "Reembolsado",
    style: "bg-purple-100 text-purple-800 border-purple-200",
  },
};

// 2. Diccionario de Estados de Formulario
export const FORM_STATUS_DICT: Record<FormStatus, UIStateConfig> = {
  COMPLETED: {
    label: "Completo",
    style: "text-emerald-600", // El punto verde se renderiza en el componente
  },
  PENDING: {
    label: "Pendiente",
    style: "text-amber-700", // El punto ámbar (fijo) se renderiza en el componente
  },
};

// 3. Diccionario de Métodos de Pago
// Alineado con PAYMENT_METHOD: "CASH", "TRANSFER", "CARD", "OTHER"
export const PAYMENT_METHOD_DICT: Record<PaymentMethod, string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia / SPEI",
  CARD: "Tarjeta",
  OTHER: "Otro",
};

// Método de pago con texto para el cliente (comprobante PDF y estado de cuenta del Magic Link)
export const PAYMENT_METHOD_LABEL_DICT: Record<PaymentMethod, string> = {
  TRANSFER: "Transferencia",
  CASH: "Efectivo",
  CARD: "Tarjeta",
  OTHER: "Otro",
};

/** Texto del método de pago para el cliente; tolera valores fuera del enum. */
export const getPaymentMethodText = (method?: string | null): string =>
  PAYMENT_METHOD_LABEL_DICT[(method ?? "").toUpperCase() as PaymentMethod] ?? (method || "Pago");

/** Concepto de un cargo de la reserva (Drawer financiero, Magic Link y estado de cuenta PDF). */
export const BOOKING_CHARGE_TYPE_DICT: Record<BookingChargeType, string> = {
  CANCELLATION_RETENTION: "Retención por cancelación",
};

/** Texto de un cargo; tolera tipos que el front aún no conoce. */
export const getBookingChargeText = (type?: string | null): string =>
  BOOKING_CHARGE_TYPE_DICT[type as BookingChargeType] ?? "Cargo";

/** Presets del modal de resolución al cancelar lugares. */
export const CANCELLATION_RESOLUTION_DICT: Record<CancellationResolutionType, string> = {
  RETAIN_PENALTY: "Retener como penalización",
  TRANSFER_TO_BOOKING: "Transferir saldo a la reserva",
  REFUND: "Devolver al cliente",
};

// Rol del pasajero dentro de su reserva (titular o acompañante)
export const PASSENGER_ROLE_DICT: Record<PassengerRole, string> = {
  TITULAR: "Titular",
  COMPANION: "Acompañante",
};

// Rol del usuario de la agencia (Configuración → Seguridad)
export const AGENCY_ROLE_DICT: Record<AgencyRole, string> = {
  ADMIN: "Administrador",
  SALES: "Ventas",
  GUIDE: "Guía",
};

/**
 * Etiquetas de los motivos de cancelación de un tour (decisión del PM, 2026-11-14). Las ve el
 * operador al cancelar y el viajero en su Magic Link, así que son textos formales y fijos.
 */
export const TOUR_CANCELLATION_REASON_DICT: Record<TourCancellationReason, string> = {
  WEATHER: "Condiciones climatológicas adversas",
  SECURITY: "Motivos de seguridad / Cierre carretero",
  LOW_SALES: "Cupo mínimo no alcanzado",
  OTHER: "Causa de fuerza mayor de la agencia",
};
