"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  DEFAULT_DASHBOARD_TAB,
  type DashboardTab,
} from "@/features/tour-dashboard/constants/dashboard-tabs";
import { TOUR_TEMPORAL_STATUS } from "@/shared/constants/domain.constants";
import { StaffShareDialog } from "@/features/tour-dashboard/components/header/StaffShareDialog";
import { CancelTourDialog } from "@/features/tour-dashboard/components/header/CancelTourDialog";
import { CancelledTourBanner } from "@/features/tour-dashboard/components/header/CancelledTourBanner";
import { RefundsPanel } from "@/features/tour-dashboard/components/finance/RefundsPanel";
import { CashSummaryCard } from "@/features/tour-dashboard/components/finance/CashSummaryCard";
import { useSubscriptionAccess } from "@/features/settings/hooks/useSubscriptionAccess";
import { TourDashboardHeader } from "@/features/tour-dashboard/components/header/TourDashboardHeader";
import { useTourDashboardByTourId } from "../hooks/useTourDashboard";
import { useSyncingBookingIds } from "../hooks/useSyncingBookingIds";
import { DashboardLoadingSkeleton } from "./passengers/PassengersSkeleton";
import { useTourSeats } from "../hooks/useTourSeats";
import { DirectEnrollmentModal } from "@/features/tour-dashboard/components/passengers/DirectEnrollmentModal";
import { DashboardTravelerTable } from "@/features/tour-dashboard/components/passengers/DashboardTravelerTable";
import { useAgency } from "@/features/settings/hooks/useAgency";
import { useAgencyBranding } from "@/features/settings/hooks/useAgencyBranding";
import { useDashboardFilters } from "../hooks/useDashboardFilters";
import {
  applyLiveSeats,
  isCancelledFilter,
  selectDashboardGroups,
  findDashboardTraveler,
  getSeatEligiblePassengers,
} from "../utils/dashboard-travelers.util";
import { getTourCancellationAmounts } from "../utils/tour-cancellation.util";
import {
  buildOperatorStatementAgency,
  downloadOperatorStatement,
} from "../utils/statement-agency.util";
import { useQueryClient } from "@tanstack/react-query";
import { TOUR_DASHBOARD_KEYS } from "@/shared/api/query-keys";
import type { TourDashboardOutput } from "../schemas/tour-dashboard.schema";
import { PaymentModalProvider } from "./finance/PaymentModalProvider";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { isNotFoundError } from "@/lib/api-error";

import { TravelersTableToolbar } from "@/features/tour-dashboard/components/passengers/TravelersTableToolbar";
import { TravelerDetailDrawer } from "@/features/tour-dashboard/components/finance/TravelerDetailDrawer";
import { TourTabsNav } from "@/features/tour-dashboard/components/header/TourTabsNav";
import { DesktopSeatingTab } from "@/features/tour-dashboard/components/seating/DesktopSeatingTab";
import { resolveTourMaxCapacity } from "@/features/tour-dashboard/utils/vehicle-capacity.util";
import { VehicleSelectionModal } from "@/features/tour-dashboard/components/seating/VehicleSelectionModal";
import { getFinanceKpis } from "../utils/finance-kpis.util";
import { MobileHeader } from "./mobile/MobileHeader";
import { MobileKpiCards } from "./mobile/MobileKpiCards";
import { MobileTabsNav } from "./mobile/MobileTabsNav";
import { LodgingTabContent } from "./lodging/LodgingTabContent";
import { useTourLodging } from "../hooks/useLodging";
import {
  countActiveRegisteredPassengers,
  countLodgingPendingPassengers,
  getLodgingTabBadgeCount,
  tourHasLodgingNights,
} from "../utils/lodging.util";
import { MobileFilters } from "./mobile/MobileFilters";
import { MobilePassengersList } from "./mobile/MobilePassengersList";
import { MobileSeatsTab } from "./mobile/MobileSeatsTab";
import {
  TOUR_DASHBOARD_GUIDED_TOUR,
  TOUR_TARGET,
} from "@/features/onboarding/constants/guided-tours";
import { useGuidedTour } from "@/features/onboarding/hooks/useGuidedTour";

interface TourDashboardViewProps {
  tourId: string;
  /**
   * Reserva a la que llevó una notificación (`/tours/[id]?bookingId=`, 2026-11-22): abre la
   * pestaña de pasajeros sin filtros, hace scroll hasta el grupo y lo resalta unos segundos.
   */
  focusBookingId?: string | null;
}

/** Tiempo que el grupo de la notificación queda resaltado. */
const FOCUS_HIGHLIGHT_MS = 4000;

/** Elemento visible (escritorio o celular; el otro está oculto con `hidden`) de una reserva. */
const findVisibleBookingElement = (bookingId: string): HTMLElement | undefined =>
  Array.from(document.querySelectorAll<HTMLElement>(`[data-booking-id="${bookingId}"]`)).find(
    (element) => element.getClientRects().length > 0,
  );

export function TourDashboardView({ tourId, focusBookingId = null }: TourDashboardViewProps) {
  const {
    data: tour,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
    dataUpdatedAt,
  } = useTourDashboardByTourId(tourId);
  // Grupos que están cambiando (baja de acompañante o cancelación total): se muestran como
  // skeleton hasta que llega el dashboard recargado, en escritorio y celular.
  const syncingBookingIds = useSyncingBookingIds({ dataUpdatedAt, isFetching });
  // Datos de la agencia para el estado de cuenta PDF (perfil, banco y colores de marca).
  const agencyQuery = useAgency();
  const brandingQuery = useAgencyBranding();
  const agency = agencyQuery.data;
  const branding = brandingQuery.data;
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const { filters, setSearchQuery, setPaymentFilter, setFormFilter, setSeatFilter, clearFilters } =
    useDashboardFilters();

  // Modo Auditoría (solo lectura): tour FINALIZADO o CANCELADO (pausado). Un tour EN CURSO sigue
  // operable: abonos de último minuto y ajustes de asiento antes de salir (decisión del PM, 2026-11-14).
  // También con la cuenta en Modo Solo Lectura por suscripción (prueba vencida o pago pendiente,
  // 2026-11-18): se consulta todo (pasajeros, croquis, manifiesto, PDF), sin ninguna mutación.
  const { canWrite } = useSubscriptionAccess();
  const isSubscriptionReadOnly = !canWrite;
  const isAuditMode =
    isSubscriptionReadOnly ||
    tour?.temporalStatus === TOUR_TEMPORAL_STATUS.FINISHED ||
    tour?.temporalStatus === TOUR_TEMPORAL_STATUS.CANCELLED;
  const requiresSeats = tour?.requiresSeats ?? Boolean(tour?.vehicle);
  // Un tour EN CURSO ya salió en su unidad: no se cambia de vehículo (petición del usuario,
  // 2026-11-17). Se conservan los ajustes de asiento y, si aún no tiene unidad, asignarla.
  const canChangeVehicle =
    !isAuditMode &&
    !(tour?.temporalStatus === TOUR_TEMPORAL_STATUS.IN_PROGRESS && Boolean(tour?.vehicle));
  // Hospedaje: pestaña en tours de varios días. Si el tour deja de serlo con la pestaña activa, se
  // muestra Pasajeros (derivado en el render). La insignia cuenta pasajeros sin cama.
  const showLodging = tour ? tourHasLodgingNights(tour.departureDateTime, tour.returnDate) : false;
  const lodgingQuery = useTourLodging(tourId, { enabled: showLodging });
  const [selectedTravelerId, setSelectedTravelerId] = useState<string | null>(null);
  const [isDirectEnrollmentOpen, setIsDirectEnrollmentOpen] = useState(false);
  const [isCancelTourOpen, setIsCancelTourOpen] = useState(false);
  const [isStaffShareOpen, setIsStaffShareOpen] = useState(false);

  // Pestaña única para escritorio y móvil (ver constants/dashboard-tabs.ts).
  const [activeTab, setActiveTab] = useState<DashboardTab>(DEFAULT_DASHBOARD_TAB);
  const [pendingSeatPassengerId, setPendingSeatPassengerId] = useState<string | null>(null);
  // "Asignar asiento a staff": excluyente con elegir pasajero (un toque en el croquis hace una cosa).
  const [isPickingStaffSeat, setIsPickingStaffSeat] = useState(false);
  const selectSeatPassenger = (passengerId: string | null): void => {
    setPendingSeatPassengerId(passengerId);
    if (passengerId) setIsPickingStaffSeat(false);
  };
  const changeStaffSeatPicking = (isPicking: boolean): void => {
    setIsPickingStaffSeat(isPicking);
    if (isPicking) setPendingSeatPassengerId(null);
  };

  // Enlace profundo desde una notificación: cada `bookingId` nuevo lleva a la lista de pasajeros
  // sin filtros (un filtro podría ocultar el grupo). Se ajusta durante el render (patrón de React
  // para derivar estado de una prop), no en un efecto.
  const router = useRouter();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const [appliedFocusId, setAppliedFocusId] = useState<string | null>(null);
  const [dismissedFocusId, setDismissedFocusId] = useState<string | null>(null);
  if (focusBookingId && focusBookingId !== appliedFocusId) {
    setAppliedFocusId(focusBookingId);
    setActiveTab("passengers");
    clearFilters();
  }
  // Al apagar el resaltado se quita `?bookingId=` de la URL (efecto de abajo). Sin el parámetro se
  // olvida el foco anterior, así otro clic en la misma notificación vuelve a enfocar el grupo.
  if (!focusBookingId && (appliedFocusId || dismissedFocusId)) {
    setAppliedFocusId(null);
    setDismissedFocusId(null);
  }
  const highlightedBookingId =
    focusBookingId && focusBookingId !== dismissedFocusId ? focusBookingId : null;
  // ¿Ya está el grupo en el dashboard? El aviso nace de una acción pública del viajero y el dashboard
  // se cachea 5 min sin refetch al enfocar: con un tour ya abierto, la caché no trae la reserva nueva.
  const isFocusedBookingLoaded = Boolean(
    focusBookingId && tour?.travelers?.some((t) => t.bookingId === focusBookingId),
  );
  const hasTour = Boolean(tour);
  const requestedRefreshFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focusBookingId) requestedRefreshFor.current = null;
    if (!focusBookingId || !hasTour || isFocusedBookingLoaded) return;
    if (requestedRefreshFor.current === focusBookingId) return; // una sola recarga por enlace
    requestedRefreshFor.current = focusBookingId;
    void refetch();
  }, [focusBookingId, hasTour, isFocusedBookingLoaded, refetch]);
  useEffect(() => {
    if (!highlightedBookingId || !isFocusedBookingLoaded) return;
    findVisibleBookingElement(highlightedBookingId)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    const timer = window.setTimeout(() => {
      setDismissedFocusId(highlightedBookingId);
      router.replace(pathname, { scroll: false });
    }, FOCUS_HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlightedBookingId, isFocusedBookingLoaded, router, pathname]);
  // Guía interactiva: se abre sola la primera vez, cuando el tour ya cargó. Los pasos cuyo
  // elemento no está en pantalla (p. ej. "Inscribir viajero" en Modo Auditoría) se omiten.
  const { start: startGuide } = useGuidedTour(TOUR_DASHBOARD_GUIDED_TOUR, {
    autoStart: Boolean(tour),
  });
  // La guía recorre la lista de pasajeros: se abre en esa pestaña.
  const handleStartGuide = (): void => {
    setActiveTab("passengers");
    window.setTimeout(() => void startGuide(), 0);
  };

  const freeSeatsCount =
    (tour?.metrics?.occupancy?.max || 0) - (tour?.metrics?.occupancy?.current || 0);

  const handleAssignSeatIntent = (passengerId: string): void => {
    setPendingSeatPassengerId(passengerId);
    if (!tour?.vehicle) {
      setIsVehicleModalOpen(true);
    } else {
      // La asignación de asientos vive en la pestaña del croquis (escritorio y móvil).
      setActiveTab("seatmap");
    }
  };

  // Cálculos de presentación (utils/dashboard-travelers.util): los mismos en escritorio y celular.
  // Asientos en vivo (misma caché que el croquis, que se actualiza al instante al asignar o liberar):
  // "Faltan por acomodar" ya no espera la respuesta de la API ni la recarga del dashboard.
  const { data: liveSeats } = useTourSeats(tourId, { enabled: Boolean(tour?.vehicle) });
  const flattenedPassengers = applyLiveSeats(
    getSeatEligiblePassengers(tour?.travelers),
    tour?.vehicle ? liveSeats : undefined,
  );
  const unassignedPassengers = flattenedPassengers.filter((p) => !p.seatNumber);
  // Filtro "Canceladas" (2026-11-17): la lista muestra las reservas que canceló el cliente, en
  // solo lectura; en su drawer solo se puede "Anular" un abono mal capturado (corte de caja).
  const isCancelledView = isCancelledFilter(filters);
  const foundTraveler = findDashboardTraveler(
    isCancelledView ? tour?.cancelledTravelers : tour?.travelers,
    selectedTravelerId,
  );
  const filteredTravelers = selectDashboardGroups(tour, filters);
  const isListReadOnly = isAuditMode || isCancelledView;
  // Motivo de solo consulta del estado de cuenta (Drawer): tour FINALIZADO o CANCELADO.
  const isTourCancelled = tour?.temporalStatus === TOUR_TEMPORAL_STATUS.CANCELLED;
  const isTourClosedForPayments =
    tour?.temporalStatus === TOUR_TEMPORAL_STATUS.FINISHED ||
    tour?.temporalStatus === TOUR_TEMPORAL_STATUS.CANCELLED;

  // Falló sin datos: motivo + Reintentar (antes el mensaje técnico sin forma de recuperarse). Un 404
  // (tour inexistente o de otra agencia) no se reintenta. Si falla una recarga con datos en caché,
  // se siguen mostrando.
  if (isError && !tour) {
    return (
      <div className="mx-auto max-w-4xl p-4 sm:p-8">
        {isNotFoundError(error) ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h3 className="text-lg font-bold text-slate-900">Tour no encontrado</h3>
            <p className="mt-1 text-sm text-slate-500">
              Es posible que se haya eliminado o que el enlace esté incompleto.
            </p>
          </div>
        ) : (
          <QueryErrorState
            resourceArticle="el"
            resourceName="Centro de Control"
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        )}
      </div>
    );
  }

  if (isLoading || !tour) {
    return <DashboardLoadingSkeleton />;
  }

  const totalEligiblePassengers = tour.metrics.logistics.total;
  const assignedSeatsCount = tour.metrics.logistics.assigned;
  const currentTab: DashboardTab =
    activeTab === "lodging" && !showLodging ? "passengers" : activeTab;
  const activeRegisteredCount = countActiveRegisteredPassengers(tour.travelers);
  const lodgingPendingCount = countLodgingPendingPassengers(
    lodgingQuery.data,
    activeRegisteredCount,
  );
  // La insignia de la pestaña solo aparece con al menos un hotel (el vacío ya cuenta cuántos esperan).
  const lodgingBadgeCount = getLodgingTabBadgeCount(lodgingQuery.data, activeRegisteredCount);
  // Cancelar el tour (decisión del PM, 2026-11-14): solo si aún opera (ni finalizado ni cancelado).
  const openCancelTour = isAuditMode ? undefined : () => setIsCancelTourOpen(true);
  // Compartir con staff: nada en un tour cerrado (Modo Auditoría: FINALIZADO o CANCELADO). Con la
  // cuenta en Solo Lectura solo se ofrece si ya hay un enlace (se puede copiar, no cambiar).
  const isTourClosed =
    tour.temporalStatus === TOUR_TEMPORAL_STATUS.FINISHED ||
    tour.temporalStatus === TOUR_TEMPORAL_STATUS.CANCELLED;
  const staffShare = tour.staffShare ?? null;
  const hasActiveStaffShare = Boolean(staffShare && !staffShare.isExpired);
  const openStaffShare =
    !isTourClosed && (canWrite || staffShare) ? () => setIsStaffShareOpen(true) : undefined;
  // Reembolsos: se registran salvo en un tour FINALIZADO (excepción del Modo Auditoría para los
  // tours cancelados).
  const canRegisterRefunds =
    !isSubscriptionReadOnly && tour.temporalStatus !== TOUR_TEMPORAL_STATUS.FINISHED;
  // Estado de cuenta PDF del operador: mismos datos en escritorio y celular.
  // Sin los datos de la agencia (cargando o consulta fallida) no se genera el PDF: saldría sin
  // nombre ni CLABE. `retryStatementAgency` vuelve a pedirlos al intentar descargar.
  const statementAgency =
    agency && branding ? buildOperatorStatementAgency(agency, branding) : null;
  const retryStatementAgency = (): void => {
    if (!agency) void agencyQuery.refetch();
    if (!branding) void brandingQuery.refetch();
  };
  const statementContext = {
    agency: statementAgency,
    onAgencyMissing: retryStatementAgency,
    tourTitle: tour.title,
    tourDepartureDate: tour.departureDateTime,
    tourReturnDate: tour.returnDate ?? null,
    tourPostPaymentInstructions: tour.postPaymentInstructions ?? null,
    tourCurrency: tour.currency,
  };
  const refundsPanel = (
    <>
      <CashSummaryCard
        cashSummary={tour.metrics.cashSummary}
        currency={tour.currency}
        defaultOpen={isTourCancelled}
      />
      <RefundsPanel
        currency={tour.currency}
        refunds={tour.refunds}
        canRegisterRefunds={canRegisterRefunds}
      />
    </>
  );

  // Acción del toast «Abono de $X registrado»: el PDF sale con el dashboard más reciente de la caché
  // (ya recargado tras el abono), no con la copia de este render.
  const downloadStatementFor = (bookingId: string): void => {
    const latest = queryClient.getQueryData<TourDashboardOutput>(
      TOUR_DASHBOARD_KEYS.detail(tourId),
    );
    const holder = (latest ?? tour).travelers.find((t) => t.bookingId === bookingId);
    if (holder) void downloadOperatorStatement(holder, statementContext);
  };

  // KPI de cobranza: caja neta, deuda de las reservas activas y proyección al 100 %.
  const finance = getFinanceKpis(tour.metrics, tour.travelers);

  return (
    <PaymentModalProvider
      tourId={tourId}
      tourCurrency={tour.currency}
      canWrite={canWrite}
      isTourClosed={isTourClosed}
      onDownloadStatement={downloadStatementFor}
    >
      <div className="flex h-full min-h-screen flex-col bg-slate-50">
        {/* VISTA DESKTOP */}
        <div className="hidden h-full w-full flex-col md:flex">
          <TourDashboardHeader
            title={tour.title}
            departureDateTime={tour.departureDateTime}
            returnDate={tour.returnDate ?? null}
            currency={tour.currency}
            metrics={tour.metrics}
            finance={finance}
            logistics={tour.metrics.logistics}
            requiresSeats={requiresSeats}
            onEnrollTraveler={isAuditMode ? undefined : () => setIsDirectEnrollmentOpen(true)}
            isEnrollmentFull={freeSeatsCount <= 0}
            onCancelTour={openCancelTour}
            onShareWithStaff={openStaffShare}
            hasActiveStaffShare={hasActiveStaffShare}
            onStartGuide={handleStartGuide}
          />
          <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
            {tour.cancellation && <CancelledTourBanner cancellation={tour.cancellation} />}
            <div data-tour={TOUR_TARGET.DASHBOARD_TABS}>
              <TourTabsNav
                requiresSeats={requiresSeats}
                showLodging={showLodging}
                lodgingPendingCount={lodgingBadgeCount}
                activeTab={currentTab}
                onTabChange={setActiveTab}
                totalPassengers={totalEligiblePassengers}
                assignedSeatsCount={assignedSeatsCount}
                vehicle={tour.vehicle}
              />
            </div>

            <div className="flex-1">
              {currentTab === "passengers" && (
                <div className="animate-in fade-in space-y-4 duration-300">
                  {refundsPanel}
                  {/* Tour cancelado por la agencia: la API no envía sus reservas, no hay nada que filtrar. */}
                  {!isTourCancelled && (
                    <div data-tour={TOUR_TARGET.DASHBOARD_FILTERS}>
                      <TravelersTableToolbar
                        searchQuery={filters.searchQuery}
                        onSearchChange={setSearchQuery}
                        paymentFilter={filters.paymentFilter}
                        onPaymentFilterChange={setPaymentFilter}
                        formFilter={filters.formFilter}
                        onFormFilterChange={setFormFilter}
                        seatFilter={filters.seatFilter}
                        onSeatFilterChange={setSeatFilter}
                        requiresSeats={requiresSeats}
                      />
                    </div>
                  )}

                  <div data-tour={TOUR_TARGET.DASHBOARD_TRAVELERS}>
                    <DashboardTravelerTable
                      tourId={tourId}
                      tourTitle={tour.title}
                      tourDepartureDate={tour.departureDateTime}
                      tourReturnDate={tour.returnDate ?? null}
                      tourPostPaymentInstructions={tour.postPaymentInstructions ?? null}
                      statementAgency={statementAgency}
                      bankAccounts={agency?.bankAccounts}
                      onStatementAgencyMissing={retryStatementAgency}
                      travelers={tour.travelers}
                      cancelledTravelers={tour.cancelledTravelers}
                      searchQuery={filters.searchQuery}
                      tourCurrency={tour.currency}
                      paymentFilter={filters.paymentFilter}
                      formFilter={filters.formFilter}
                      seatFilter={filters.seatFilter}
                      isAuditMode={isListReadOnly}
                      freeSeatsCount={freeSeatsCount}
                      onRowClick={(id) => setSelectedTravelerId(id)}
                      onAssignSeatClick={handleAssignSeatIntent}
                      onClearFilters={clearFilters}
                      requiresSeats={requiresSeats}
                      isTourCancelled={isTourCancelled}
                      highlightedBookingId={highlightedBookingId}
                      syncingBookingIds={syncingBookingIds}
                    />
                  </div>
                </div>
              )}

              {currentTab === "lodging" && (
                <LodgingTabContent
                  tourId={tourId}
                  tourTitle={tour.title}
                  departureDateTime={tour.departureDateTime}
                  returnDate={tour.returnDate}
                  unassignedPassengersCount={lodgingPendingCount}
                  readOnly={isAuditMode}
                />
              )}

              {currentTab === "seatmap" && (
                <DesktopSeatingTab
                  tourId={tourId}
                  vehicle={tour.vehicle}
                  staffCapacity={tour.staffCapacity}
                  eligiblePassengers={flattenedPassengers}
                  pendingSeatPassengerId={pendingSeatPassengerId}
                  onSelectPassenger={selectSeatPassenger}
                  isPickingStaffSeat={isPickingStaffSeat}
                  onPickingStaffSeatChange={changeStaffSeatPicking}
                  onChangeVehicleClick={
                    canChangeVehicle ? () => setIsVehicleModalOpen(true) : undefined
                  }
                  isAuditMode={isAuditMode}
                />
              )}
            </div>
          </div>
        </div>

        {/* VISTA MOBILE */}
        <div className="mx-auto block w-full max-w-lg space-y-5 px-4 py-5 pb-24 md:hidden">
          <MobileHeader
            tourTitle={tour.title}
            departureDateTime={tour.departureDateTime}
            returnDate={tour.returnDate ?? null}
            onEnrollTraveler={isAuditMode ? undefined : () => setIsDirectEnrollmentOpen(true)}
            isEnrollmentFull={freeSeatsCount <= 0}
            onCancelTour={openCancelTour}
            onShareWithStaff={openStaffShare}
            hasActiveStaffShare={hasActiveStaffShare}
            onStartGuide={handleStartGuide}
          />

          {tour.cancellation && <CancelledTourBanner cancellation={tour.cancellation} />}

          <div data-tour={TOUR_TARGET.DASHBOARD_KPIS}>
            <MobileKpiCards
              metrics={tour.metrics}
              finance={finance}
              currency={tour.currency}
              requiresSeats={requiresSeats}
            />
          </div>

          <div data-tour={TOUR_TARGET.DASHBOARD_TABS}>
            <MobileTabsNav
              showLodging={showLodging}
              lodgingPendingCount={lodgingBadgeCount}
              activeTab={currentTab}
              onTabChange={setActiveTab}
              totalPassengers={totalEligiblePassengers}
              assignedCount={assignedSeatsCount}
              totalBookedPax={totalEligiblePassengers}
              requiresSeats={requiresSeats}
            />
          </div>

          {currentTab === "lodging" ? (
            <LodgingTabContent
              tourId={tourId}
              tourTitle={tour.title}
              departureDateTime={tour.departureDateTime}
              returnDate={tour.returnDate}
              unassignedPassengersCount={lodgingPendingCount}
              readOnly={isAuditMode}
            />
          ) : currentTab === "passengers" ? (
            <div className="animate-in fade-in space-y-4 duration-300">
              {refundsPanel}
              {/* Tour cancelado por la agencia: la API no envía sus reservas, no hay nada que filtrar. */}
              {!isTourCancelled && (
                <div data-tour={TOUR_TARGET.DASHBOARD_FILTERS}>
                  <MobileFilters
                    searchQuery={filters.searchQuery}
                    onSearchChange={setSearchQuery}
                    paymentFilter={filters.paymentFilter}
                    onPaymentFilterChange={setPaymentFilter}
                    formFilter={filters.formFilter}
                    onFormFilterChange={setFormFilter}
                    seatFilter={filters.seatFilter}
                    onSeatFilterChange={setSeatFilter}
                    requiresSeats={requiresSeats}
                  />
                </div>
              )}

              <div data-tour={TOUR_TARGET.DASHBOARD_TRAVELERS}>
                <MobilePassengersList
                  tourId={tourId}
                  requiresSeats={requiresSeats}
                  freeSeatsCount={freeSeatsCount}
                  travelers={filteredTravelers}
                  tourCurrency={tour.currency}
                  isAuditMode={isListReadOnly}
                  statementContext={statementContext}
                  bankAccounts={agency?.bankAccounts}
                  onAssignSeatClick={handleAssignSeatIntent}
                  onRowClick={(id) => setSelectedTravelerId(id)}
                  highlightedBookingId={highlightedBookingId}
                  syncingBookingIds={syncingBookingIds}
                  isCancelledView={isCancelledView}
                  activeCount={tour.travelers.length}
                  cancelledCount={tour.cancelledTravelers?.length ?? 0}
                  onClearFilters={clearFilters}
                  isTourCancelled={isTourCancelled}
                />
              </div>
            </div>
          ) : (
            <MobileSeatsTab
              tourId={tourId}
              vehicle={tour.vehicle}
              assignedSeatsCount={assignedSeatsCount}
              staffCapacity={tour.staffCapacity}
              unassignedEligibles={unassignedPassengers}
              allEligiblePassengers={flattenedPassengers}
              onOpenVehicleSelection={isAuditMode ? undefined : () => setIsVehicleModalOpen(true)}
              isAuditMode={isAuditMode}
              canChangeVehicle={canChangeVehicle}
              pendingSeatPassengerId={pendingSeatPassengerId}
              setPendingSeatPassengerId={selectSeatPassenger}
              isPickingStaffSeat={isPickingStaffSeat}
              onPickingStaffSeatChange={changeStaffSeatPicking}
            />
          )}
        </div>

        <TravelerDetailDrawer
          tourId={tourId}
          traveler={foundTraveler}
          tourCurrency={tour.currency}
          isOpen={!!selectedTravelerId}
          onClose={() => setSelectedTravelerId(null)}
          // Reserva cancelada por el cliente: solo lectura, pero se puede anular un abono mal
          // capturado (corte de caja). En Modo Auditoría (tour finalizado o cancelado), nada.
          isAuditMode={isListReadOnly}
          canVoidPayments={!isAuditMode}
          canWrite={canWrite}
          isTourClosed={isTourClosedForPayments}
        />

        <DirectEnrollmentModal
          tourId={tourId}
          isOpen={isDirectEnrollmentOpen}
          onClose={() => setIsDirectEnrollmentOpen(false)}
          freeSeatsCount={freeSeatsCount}
        />

        <VehicleSelectionModal
          tourId={tourId}
          isOpen={isVehicleModalOpen}
          onClose={() => setIsVehicleModalOpen(false)}
          occupiedSeats={tour.metrics.occupancy.current}
          staffCapacity={tour.staffCapacity}
          maxCapacity={resolveTourMaxCapacity({
            maxCapacity: tour.maxCapacity,
            sellableCapacity: tour.metrics.occupancy.max,
            staffCapacity: tour.staffCapacity,
          })}
          assignedSeatsCount={assignedSeatsCount}
          currentVehicle={tour.vehicle}
          onSuccess={() => setActiveTab("seatmap")}
        />

        <StaffShareDialog
          tourId={tourId}
          tourTitle={tour.title}
          departureDate={tour.departureDateTime}
          staffShare={staffShare}
          canManage={canWrite}
          open={isStaffShareOpen}
          onOpenChange={setIsStaffShareOpen}
        />

        <CancelTourDialog
          tourId={tourId}
          tourTitle={tour.title}
          activeBookings={tour.travelers.length}
          {...getTourCancellationAmounts(tour.metrics.revenue.collected, tour.travelers)}
          currency={tour.currency}
          open={isCancelTourOpen}
          onOpenChange={setIsCancelTourOpen}
        />
      </div>
    </PaymentModalProvider>
  );
}
