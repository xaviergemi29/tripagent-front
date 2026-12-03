import type {
  PaymentFilter,
  RegistrationFilter,
  SeatFilter,
} from "@/features/tour-dashboard/utils/dashboard-travelers.util";

/**
 * Opciones de los filtros de la lista de pasajeros del Centro de Control. Única definición para
 * escritorio (`TravelersTableToolbar`) y celular (`MobileFilters`): mismas etiquetas y mismo orden.
 */
export interface DashboardFilterOption<T extends string> {
  value: T;
  label: string;
}

export const PAYMENT_FILTER_OPTIONS: readonly DashboardFilterOption<PaymentFilter>[] = [
  { value: "ALL", label: "Pagos: Todos" },
  { value: "UNPAID", label: "Sin pago" },
  { value: "PARTIAL", label: "Abono parcial" },
  { value: "PAID", label: "Liquidados" },
  // Reservas canceladas por el cliente: solo consulta y anular abonos (2026-11-17).
  { value: "CANCELLED", label: "Canceladas" },
];

export const REGISTRATION_FILTER_OPTIONS: readonly DashboardFilterOption<RegistrationFilter>[] = [
  { value: "ALL", label: "Registro: Todos" },
  { value: "PENDING", label: "Pendientes" },
  { value: "COMPLETED", label: "Completos" },
];

/** Solo se muestra si el tour usa asientos (`requiresSeats`). */
export const SEAT_FILTER_OPTIONS: readonly DashboardFilterOption<SeatFilter>[] = [
  { value: "ALL", label: "Asientos: Todos" },
  { value: "UNASSIGNED", label: "Sin asignar" },
  { value: "ASSIGNED", label: "Asignados" },
];

/** Nombres accesibles de cada filtro (escritorio y celular). */
export const DASHBOARD_FILTER_LABELS = {
  search: "Buscar viajero o teléfono",
  payment: "Filtrar por pago",
  registration: "Filtrar por registro",
  seat: "Filtrar por asiento",
} as const;
