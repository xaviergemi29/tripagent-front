import type { SeatInfo } from "@/features/tour-dashboard/hooks/useTourSeats";
import type {
  CompanionOutput,
  FlattenedPassenger,
  TitularRowOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import {
  type BookingPaymentStatus,
  FORM_STATUS,
  PAYMENT_STATUS,
} from "@/shared/constants/domain.constants";
import { matchesSearch } from "@/shared/utils/search.util";

/**
 * Lógica de presentación del Centro de Control sobre la lista de grupos que entrega la API
 * (`GET /dashboards/:tourId`). No recalcula dinero ni reglas de negocio: solo filtra, aplana y
 * clasifica lo que ya viene calculado. Única implementación para escritorio y celular.
 */

export type PaymentFilter = "ALL" | "UNPAID" | "PARTIAL" | "PAID" | "CANCELLED";

/**
 * Opción "Canceladas" del filtro de pagos (2026-11-17): en lugar de los grupos activos muestra las
 * reservas que canceló el cliente (`cancelledTravelers`), en solo lectura salvo "Anular" abonos.
 */
export const CANCELLED_PAYMENT_FILTER = "CANCELLED";

/** ¿El filtro de pagos muestra las reservas canceladas por el cliente? */
export const isCancelledFilter = (filters: Pick<DashboardFilters, "paymentFilter">): boolean =>
  filters.paymentFilter === CANCELLED_PAYMENT_FILTER;
export type RegistrationFilter = "ALL" | "PENDING" | "COMPLETED";
export type SeatFilter = "ALL" | "UNASSIGNED" | "ASSIGNED";

export interface DashboardFilters {
  searchQuery: string;
  paymentFilter: PaymentFilter | string;
  formFilter: RegistrationFilter | string;
  seatFilter: SeatFilter | string;
}

export const EMPTY_DASHBOARD_FILTERS: DashboardFilters = {
  searchQuery: "",
  paymentFilter: "ALL",
  formFilter: "ALL",
  seatFilter: "ALL",
};

interface GroupPaymentInput {
  paymentStatus: BookingPaymentStatus;
  paidAmount: number;
  balance: number;
}

/**
 * Estado de pago que se muestra para el grupo. Tolera datos inconsistentes: con dinero abonado y
 * sin saldo cuenta como pagado; con cualquier abono, como parcial. `REFUNDED` sin dinero = sin pago.
 */
export function resolveGroupPaymentStatus({
  paymentStatus,
  paidAmount,
  balance,
}: GroupPaymentInput): Exclude<PaymentFilter, "ALL" | "CANCELLED"> {
  if (paymentStatus === PAYMENT_STATUS.PAID || (paidAmount > 0 && balance <= 0)) return "PAID";
  if (paidAmount > 0 || paymentStatus === PAYMENT_STATUS.PARTIAL) return "PARTIAL";
  return "UNPAID";
}

/**
 * La reserva ya tiene dinero registrado: habilita el estado de cuenta PDF del operador
 * (misma regla en la fila de escritorio y en la tarjeta del celular).
 */
export function hasRegisteredPayments(
  titular: Pick<GroupPaymentInput, "paymentStatus" | "paidAmount">,
) {
  return titular.paidAmount > 0 || titular.paymentStatus !== PAYMENT_STATUS.PENDING;
}

/**
 * WhatsApp actual del lugar para la transferencia (E.164):
 * la API manda "Sin teléfono" si no hay número.
 */
export function toTransferWhatsapp(whatsapp: string): string | null {
  return /^\+\d{8,15}$/.test(whatsapp) ? whatsapp : null;
}

/** Titular o acompañante por nombre (sin acentos) o WhatsApp (solo dígitos; "Sin teléfono" no cuenta). */
const groupMatchesSearch = (titular: TitularRowOutput, searchQuery: string): boolean => {
  const matches = (person: { fullName: string; whatsapp: string }) =>
    matchesSearch(searchQuery, { texts: [person.fullName], phones: [person.whatsapp] });
  return matches(titular) || (titular.companions?.some(matches) ?? false);
};

/** El grupo está completo solo si el titular y todos sus acompañantes llenaron el formulario. */
const groupRegistrationStatus = (titular: TitularRowOutput): "COMPLETED" | "PENDING" =>
  titular.formStatus === FORM_STATUS.COMPLETED &&
  (titular.companions?.every((c) => c.formStatus === FORM_STATUS.COMPLETED) ?? true)
    ? "COMPLETED"
    : "PENDING";

const matchesSeat = (titular: TitularRowOutput, seatFilter: string): boolean => {
  const members = [titular, ...(titular.companions || [])];
  // Basta un integrante sin asiento para que el grupo requiera atención.
  if (seatFilter === "UNASSIGNED") return members.some((member) => !member.seatLabel);
  if (seatFilter === "ASSIGNED") return members.every((member) => !!member.seatLabel);
  return true;
};

/** Grupos que cumplen todos los filtros (búsqueda por titular o acompañante, pago, formulario, asiento). */
export function filterDashboardTravelers(
  travelers: TitularRowOutput[] | undefined,
  { searchQuery, paymentFilter, formFilter, seatFilter }: DashboardFilters,
): TitularRowOutput[] {
  if (!travelers) return [];
  return travelers.filter(
    (titular) =>
      groupMatchesSearch(titular, searchQuery) &&
      (paymentFilter === "ALL" || resolveGroupPaymentStatus(titular) === paymentFilter) &&
      (formFilter === "ALL" || groupRegistrationStatus(titular) === formFilter) &&
      (seatFilter === "ALL" || matchesSeat(titular, seatFilter)),
  );
}

/**
 * Grupos que muestra la lista del Centro de Control según los filtros (escritorio y celular):
 * con "Canceladas", las reservas canceladas por el cliente (solo se aplica la búsqueda: formulario
 * y asiento ya no significan nada en una reserva cancelada); si no, los grupos activos filtrados.
 */
export function selectDashboardGroups(
  dashboard:
    { travelers?: TitularRowOutput[]; cancelledTravelers?: TitularRowOutput[] } | undefined,
  filters: DashboardFilters,
): TitularRowOutput[] {
  if (isCancelledFilter(filters)) {
    return (dashboard?.cancelledTravelers ?? []).filter((titular) =>
      groupMatchesSearch(titular, filters.searchQuery),
    );
  }
  return filterDashboardTravelers(dashboard?.travelers, filters);
}

/**
 * Pasajeros que pueden recibir asiento: solo los grupos con anticipo cubierto
 * (`hasSeatRight`, regla 8; lo calcula la API). El titular lleva el tamaño del grupo.
 */
export function getSeatEligiblePassengers(
  travelers: TitularRowOutput[] | undefined,
): FlattenedPassenger[] {
  if (!travelers) return [];
  return travelers.flatMap((titular) => {
    if (!titular.hasSeatRight) return [];
    return [
      {
        id: titular.id,
        fullName: titular.fullName,
        bookingId: titular.bookingId,
        seatNumber: titular.seatLabel,
        role: titular.role,
        paxCount: titular.groupSize,
      },
      ...(titular.companions || []).map((companion) => ({
        id: companion.id,
        fullName: companion.fullName,
        bookingId: titular.bookingId,
        seatNumber: companion.seatLabel,
        role: companion.role,
        paxCount: 1,
      })),
    ];
  });
}

/**
 * Asiento de cada pasajero según la caché de asientos (`useTourSeats`), que el croquis actualiza al
 * instante (actualización optimista). El dashboard solo se entera tras la respuesta de la API y su
 * propia recarga: hasta entonces "Faltan por acomodar" seguía mostrando al pasajero ya acomodado
 * (o no mostraba al recién liberado). Sin asientos cargados, se respeta el dato del dashboard.
 */
export function applyLiveSeats<T extends { id: string; seatNumber?: string | null }>(
  passengers: T[],
  seats: ReadonlyArray<Pick<SeatInfo, "seatLabel" | "status" | "passenger">> | undefined,
): T[] {
  if (!seats) return passengers;
  const seatByPassenger = new Map<string, string>();
  for (const seat of seats) {
    if (seat.status === "ASSIGNED" && seat.passenger) {
      seatByPassenger.set(seat.passenger.id, seat.seatLabel);
    }
  }
  return passengers.map((passenger) => ({
    ...passenger,
    seatNumber: seatByPassenger.get(passenger.id) ?? null,
  }));
}

/** Titular o acompañante con ese id (para el drawer de detalle), o null. */
export function findDashboardTraveler(
  travelers: TitularRowOutput[] | undefined,
  travelerId: string | null,
): TitularRowOutput | CompanionOutput | null {
  if (!travelerId || !travelers) return null;
  for (const titular of travelers) {
    if (titular.id === travelerId) return titular;
    const companion = titular.companions?.find((c) => c.id === travelerId);
    if (companion) return companion;
  }
  return null;
}

export interface TravelerListEmptyState {
  message: string;
  /** Ofrecer "Limpiar filtros" (hay reservas, pero los filtros las ocultan). */
  canClearFilters: boolean;
}

/**
 * Estado vacío de la lista de reservas (escritorio y celular), o `null` si hay grupos visibles:
 * - tour cancelado por la agencia: la API ya no manda sus reservas (`travelers` y
 *   `cancelledTravelers` vacíos; las que tenían abonos llegan en `refunds`), así que no se dice
 *   "aún no hay viajeros" sino dónde están;
 * - sin reservas activas (y sin el filtro "Canceladas"): aún no hay viajeros;
 * - "Canceladas" sin reservas canceladas por el cliente;
 * - los filtros no dejan ninguna.
 */
export function getTravelerListEmptyState({
  isCancelledView,
  activeCount,
  cancelledCount,
  visibleCount,
  isTourCancelled = false,
}: {
  isCancelledView: boolean;
  activeCount: number;
  cancelledCount: number;
  visibleCount: number;
  /** Tour CANCELADO por la agencia. */
  isTourCancelled?: boolean;
}): TravelerListEmptyState | null {
  if (visibleCount > 0) return null;
  if (isTourCancelled) {
    return {
      message:
        "Este tour fue cancelado y sus reservas ya no están activas. Las que tenían abonos aparecen en «Reembolsos».",
      canClearFilters: false,
    };
  }
  if (!isCancelledView && activeCount === 0) {
    return { message: "Aún no hay viajeros registrados en este tour.", canClearFilters: false };
  }
  if (isCancelledView && cancelledCount === 0) {
    return {
      message: "No hay reservas canceladas por el cliente en este tour.",
      canClearFilters: true,
    };
  }
  return { message: "No se encontraron viajeros con los filtros actuales.", canClearFilters: true };
}
