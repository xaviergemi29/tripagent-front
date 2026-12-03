import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PASSENGER_ROLE, TOUR_TEMPORAL_STATUS } from "@/shared/constants/domain.constants";
import type { TourDashboardOutput } from "../../schemas/tour-dashboard.schema";
import { TourDashboardView } from "../TourDashboardView";
import { makeHotel, makeRoom, PASSENGERS } from "../../utils/__tests__/lodging.fixtures";

// Cuenta operativa salvo en el caso del Modo Solo Lectura por suscripción (2026-11-18).
let subscriptionReadOnly = false;
vi.mock("@/features/settings/hooks/useSubscriptionAccess", () => ({
  SUBSCRIPTION_SETTINGS_HREF: "/settings?tab=subscription",
  useSubscriptionAccess: () => ({
    isReadOnly: subscriptionReadOnly,
    isLoading: false,
    canWrite: !subscriptionReadOnly,
    subscription: undefined,
  }),
}));

// El resaltado de una notificación limpia `?bookingId=` de la URL al apagarse.
const routerReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplace, push: vi.fn() }),
  usePathname: () => "/tours/92779764-2131-4c4b-8153-398fbd74bfad",
}));

// Contenedor del Centro de Control: compone escritorio y celular con un solo estado (pestaña y
// filtros). Los datos del tour y de la agencia se simulan en sus hooks; la red queda bloqueada.

const dashboardQuery = vi.fn();
vi.mock("../../hooks/useTourDashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../hooks/useTourDashboard")>()),
  useTourDashboardByTourId: () => dashboardQuery(),
}));
let lodgingHotels: unknown[] = [];
vi.mock("../../hooks/useLodging", () => ({
  useTourLodging: () => ({
    data: {
      hotels: lodgingHotels,
      passengers: lodgingHotels.length > 0 ? PASSENGERS : [],
      totalRooms: 0,
      totalCapacity: 0,
    },
  }),
  useRegisterLodgingRooms: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/features/settings/hooks/useAgency", () => ({
  useAgency: () => ({ data: { name: "Viajes Xalapa", bankAccounts: [] } }),
}));
vi.mock("@/features/settings/hooks/useAgencyBranding", () => ({
  useAgencyBranding: () => ({ data: undefined }),
}));
// Ninguna petición real: cualquier llamada queda pendiente.
vi.mock("@/lib/api-client", () => ({
  apiClient: {
    get: () => new Promise(() => {}),
    post: () => new Promise(() => {}),
    patch: () => new Promise(() => {}),
    delete: () => new Promise(() => {}),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TOUR_ID = "92779764-2131-4c4b-8153-398fbd74bfad";

const titular = (id: string, fullName: string, overrides: Record<string, unknown> = {}) => ({
  id,
  bookingId: `${id.slice(0, -1)}b`,
  role: PASSENGER_ROLE.TITULAR,
  fullName,
  whatsapp: "2281234567",
  groupSize: 1,
  unitPrice: 1500,
  bookingStatus: "PENDING",
  requiredDeposit: 500,
  hasSeatRight: false,
  bookedAt: new Date().toISOString(),
  formStatus: "COMPLETED",
  seatLabel: null,
  boardingPoint: "Plaza",
  boardingPointDetails: null,
  magicToken: null,
  paymentStatus: "PENDING",
  paidAmount: 0,
  balance: 1500,
  companions: [],
  ...overrides,
});

const dashboard = (overrides: Partial<TourDashboardOutput> = {}) =>
  ({
    id: TOUR_ID,
    title: "Huasteca Potosina",
    currency: "MXN",
    departureDateTime: "2026-12-20T00:00:00.000Z",
    returnDate: null,
    postPaymentInstructions: null,
    temporalStatus: TOUR_TEMPORAL_STATUS.UPCOMING,
    requiresSeats: false,
    metrics: {
      occupancy: { max: 20, current: 2 },
      revenue: { projected: 3000, collected: 500 },
      pendingValidations: 0,
      logistics: { total: 0, assigned: 0, unassigned: 0 },
    },
    vehicle: null,
    staffCapacity: 0,
    travelers: [
      titular("11111111-1111-4111-8111-111111111111", "Ana Torres", {
        paymentStatus: "PARTIAL",
        paidAmount: 500,
        balance: 1000,
      }),
      titular("22222222-2222-4222-8222-222222222222", "Beto Ruiz"),
    ],
    cancellation: null,
    refunds: [],
    ...overrides,
  }) as TourDashboardOutput;

const renderView = (focusBookingId: string | null = null) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<TourDashboardView tourId={TOUR_ID} focusBookingId={focusBookingId} />, {
    wrapper,
  });
};

beforeEach(() => {
  subscriptionReadOnly = false;
  routerReplace.mockReset();
  dashboardQuery.mockReset();
  dashboardQuery.mockReturnValue({ data: dashboard(), isLoading: false, isError: false });
});

describe("TourDashboardView", () => {
  it("?bookingId= de una reserva que la caché aún no trae: recarga el dashboard una vez y la resalta", () => {
    const newId = "33333333-3333-4333-8333-33333333333b";
    const refetch = vi.fn();
    const stale = dashboard();
    dashboardQuery.mockReturnValue({ data: stale, isLoading: false, isError: false, refetch });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { rerender } = render(<TourDashboardView tourId={TOUR_ID} focusBookingId={newId} />, {
      wrapper,
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(document.querySelector(`[data-booking-id="${newId}"]`)).toBeNull();

    // Llega el dashboard fresco con la reserva nueva.
    const fresh = dashboard();
    fresh.travelers = [
      ...fresh.travelers,
      titular("33333333-3333-4333-8333-333333333333", "Carla Soto", { bookingId: newId }),
    ] as TourDashboardOutput["travelers"];
    dashboardQuery.mockReturnValue({ data: fresh, isLoading: false, isError: false, refetch });
    rerender(<TourDashboardView tourId={TOUR_ID} focusBookingId={newId} />);
    const row = document.querySelector(`[data-booking-id="${newId}"]`);
    expect(row!.className).toMatch(/bg-indigo-50/);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("?bookingId= (notificación): resalta el grupo en escritorio y celular, y luego se apaga", () => {
    vi.useFakeTimers();
    try {
      const betoBookingId = "22222222-2222-4222-8222-22222222222b";
      renderView(betoBookingId);

      const highlighted = document.querySelectorAll(`[data-booking-id="${betoBookingId}"]`);
      expect(highlighted).toHaveLength(2); // fila de escritorio + tarjeta del celular
      const [row, card] = Array.from(highlighted);
      expect(row!.className).toMatch(/bg-indigo-50/);
      expect(card!.className).toMatch(/ring-indigo-400/);
      const anaRow = document.querySelector(
        '[data-booking-id="11111111-1111-4111-8111-11111111111b"]',
      );
      expect(anaRow!.className).not.toMatch(/bg-indigo-50/);

      act(() => vi.advanceTimersByTime(4000));
      expect(row!.className).not.toMatch(/bg-indigo-50/);
      expect(card!.className).not.toMatch(/ring-indigo-400/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("al apagar el resaltado quita ?bookingId= y otro clic en la misma notificación vuelve a resaltar", () => {
    vi.useFakeTimers();
    try {
      const betoBookingId = "22222222-2222-4222-8222-22222222222b";
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
      const view = (focus: string | null) => (
        <TourDashboardView tourId={TOUR_ID} focusBookingId={focus} />
      );
      const { rerender } = render(view(betoBookingId), { wrapper });
      const row = () => document.querySelector(`[data-booking-id="${betoBookingId}"]`)!;

      act(() => vi.advanceTimersByTime(4000));
      expect(row().className).not.toMatch(/bg-indigo-50/);
      expect(routerReplace).toHaveBeenCalledWith(`/tours/${TOUR_ID}`, { scroll: false });

      // La URL ya no trae el parámetro; el segundo clic lo vuelve a poner.
      rerender(view(null));
      rerender(view(betoBookingId));
      expect(row().className).toMatch(/bg-indigo-50/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("mientras carga no muestra el tour", () => {
    dashboardQuery.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    renderView();
    expect(screen.queryByText("Huasteca Potosina")).not.toBeInTheDocument();
    // Skeleton con la forma de la lista (escritorio y celular), anunciado como estado.
    expect(screen.getByRole("status", { name: "Cargando pasajeros" })).toBeInTheDocument();
  });

  it("si falla muestra el aviso con Volver a intentar, sin el error técnico", async () => {
    const refetch = vi.fn();
    dashboardQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: 500, message: "Error interno del servidor" },
      refetch,
      isFetching: false,
    });
    renderView();
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos cargar el Centro de Control");
    expect(screen.queryByText(/Error interno del servidor/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Volver a intentar/ }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("un 404 dice 'Tour no encontrado' y no ofrece reintentar", () => {
    dashboardQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: 404, message: "Tour no encontrado" },
      refetch: vi.fn(),
      isFetching: false,
    });
    renderView();
    expect(screen.getByRole("heading", { name: "Tour no encontrado" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Volver a intentar/ })).not.toBeInTheDocument();
  });

  it("los filtros son un solo estado para escritorio y celular", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.getByText("Mostrando 2 reservas")).toBeInTheDocument();

    // Se escribe en el buscador de escritorio; la lista del celular también se filtra.
    const [desktopSearch] = screen.getAllByPlaceholderText("Buscar viajero o teléfono...");
    await user.type(desktopSearch!, "beto");
    // Concordancia: una sola reserva en singular.
    expect(screen.getByText("Mostrando 1 reserva")).toBeInTheDocument();
  });

  it("filtros homologados: mismas opciones y orden en escritorio y celular", () => {
    renderView();
    const optionTexts = (select: HTMLElement) =>
      Array.from(select.querySelectorAll("option")).map((option) => option.textContent);
    const paymentSelects = screen.getAllByRole("combobox", { name: "Filtrar por pago" });
    const registrationSelects = screen.getAllByRole("combobox", { name: "Filtrar por registro" });
    expect(paymentSelects).toHaveLength(2);
    expect(optionTexts(paymentSelects[0]!)).toEqual([
      "Pagos: Todos",
      "Sin pago",
      "Abono parcial",
      "Liquidados",
      "Canceladas",
    ]);
    expect(optionTexts(paymentSelects[1]!)).toEqual(optionTexts(paymentSelects[0]!));
    expect(optionTexts(registrationSelects[0]!)).toEqual([
      "Registro: Todos",
      "Pendientes",
      "Completos",
    ]);
    expect(optionTexts(registrationSelects[1]!)).toEqual(optionTexts(registrationSelects[0]!));
    // Tour sin transporte: no hay filtro de asientos ni KPI de asignación de asientos.
    expect(screen.queryByRole("combobox", { name: "Filtrar por asiento" })).not.toBeInTheDocument();
    expect(screen.queryByText("Asignación de asientos")).not.toBeInTheDocument();
  });

  it("con transporte: filtro de asientos en ambas vistas", () => {
    dashboardQuery.mockReturnValue({
      data: dashboard({ requiresSeats: true }),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      isFetching: false,
    });
    renderView();
    const seatSelects = screen.getAllByRole("combobox", { name: "Filtrar por asiento" });
    expect(seatSelects).toHaveLength(2);
    expect(
      Array.from(seatSelects[1]!.querySelectorAll("option")).map((o) => o.textContent),
    ).toEqual(["Asientos: Todos", "Sin asignar", "Asignados"]);
  });

  it("celular sin resultados: «Limpiar filtros» (44 px) restaura la lista", async () => {
    const user = userEvent.setup();
    renderView();
    const [, mobileSearch] = screen.getAllByRole("textbox", { name: "Buscar viajero o teléfono" });
    await user.type(mobileSearch!, "zzz");
    expect(screen.queryByText(/^Mostrando/)).not.toBeInTheDocument();

    const clearButtons = screen.getAllByRole("button", { name: "Limpiar filtros" });
    expect(clearButtons).toHaveLength(2); // escritorio y celular, mismo estado
    const mobileClear = clearButtons[1]!;
    expect(mobileClear).toHaveClass("h-11");
    await user.click(mobileClear);
    expect(screen.getByText("Mostrando 2 reservas")).toBeInTheDocument();
    expect(mobileSearch).toHaveValue("");
  });

  it("tour operable: permite nueva reserva y cancelar el tour desde el menú ⋮", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.getAllByRole("button", { name: /Inscribir viajero/ }).length).toBeGreaterThan(0);
    // «Cancelar tour» ya no es un botón suelto: vive en «Más opciones del tour».
    expect(screen.queryByRole("button", { name: /Cancelar tour/ })).not.toBeInTheDocument();
    const [desktopMenu] = screen.getAllByRole("button", { name: "Más opciones del tour" });
    await user.click(desktopMenu!);
    expect(await screen.findByRole("menuitem", { name: /Cancelar tour/ })).toBeInTheDocument();
  });

  it("cuenta en Modo Solo Lectura por suscripción: un tour próximo se consulta sin acciones", () => {
    subscriptionReadOnly = true;
    renderView();
    expect(screen.queryByRole("button", { name: /Inscribir viajero/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar tour/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Ana Torres").length).toBeGreaterThan(0);
  });

  it("filtro «Canceladas»: reservas canceladas por el cliente en solo lectura; el drawer solo permite anular", async () => {
    // Decisión del usuario (2026-11-17): corte de caja de un abono mal capturado después de cancelar.
    const user = userEvent.setup();
    dashboardQuery.mockReturnValue({
      data: dashboard({
        cancelledTravelers: [
          titular("33333333-3333-4333-8333-333333333333", "Carla Díaz", {
            bookingStatus: "CANCELLED",
            paymentStatus: "PAID",
            paidAmount: 1500,
            balance: 0,
            retainedPenaltyTotal: 1500,
            payments: [
              {
                id: "pay-1",
                amount: 1500,
                method: "CASH",
                type: "PAYMENT",
                createdAt: "2026-11-11T10:00:00.000Z",
                referenceInfo: null,
                registeredBy: null,
                amountUSD: null,
                amountMXN: null,
                exchangeRate: null,
              },
            ],
          }),
        ],
      } as unknown as Partial<TourDashboardOutput>),
      isLoading: false,
      isError: false,
    });
    renderView();

    const [desktopPaymentFilter] = screen.getAllByDisplayValue("Pagos: Todos");
    await user.selectOptions(desktopPaymentFilter!, "CANCELLED");

    expect(screen.getAllByText("Carla Díaz").length).toBeGreaterThan(0);
    expect(screen.queryByText("Ana Torres")).not.toBeInTheDocument();
    expect(screen.getAllByText(/Retenido: \$1,500\.00 MXN/).length).toBeGreaterThan(0);

    await user.click(screen.getAllByRole("button", { name: "Ver estado de cuenta" })[0]!);
    // Solo lectura: sin registrar abonos ni cancelar; "Anular" sí.
    expect(screen.queryByText(/Registrar abono/)).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelar reserva completa")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Anular abono" }));

    // Ya no acepta abonos: no se ofrece volver a capturar, y se explica el efecto en la retención.
    expect(screen.queryByText("Anular y volver a capturar")).not.toBeInTheDocument();
    expect(
      screen.getByText(/la retención se ajustará a lo que realmente se pagó/),
    ).toBeInTheDocument();
  });

  it("filtro «Canceladas» sin reservas canceladas: lo dice en lugar de una lista vacía", async () => {
    const user = userEvent.setup();
    renderView();
    const [desktopPaymentFilter] = screen.getAllByDisplayValue("Pagos: Todos");
    await user.selectOptions(desktopPaymentFilter!, "CANCELLED");
    // Mismo estado vacío en escritorio y celular (un solo filtro para ambos).
    expect(
      screen.getAllByText("No hay reservas canceladas por el cliente en este tour."),
    ).toHaveLength(2);
  });

  it("Modo Auditoría (FINALIZADO): sin nueva reserva ni cancelar", () => {
    dashboardQuery.mockReturnValue({
      data: dashboard({ temporalStatus: TOUR_TEMPORAL_STATUS.FINISHED }),
      isLoading: false,
      isError: false,
    });
    renderView();
    expect(screen.queryByRole("button", { name: /Inscribir viajero/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar tour/ })).not.toBeInTheDocument();
  });

  it("tour CANCELADO: sin buscador ni filtros, con el aviso que remite a «Reembolsos»", () => {
    dashboardQuery.mockReturnValue({
      data: dashboard({
        temporalStatus: TOUR_TEMPORAL_STATUS.CANCELLED,
        travelers: [],
        cancellation: {
          cancelledAt: "2026-12-03T10:00:00.000Z",
          reason: "WEATHER",
          note: null,
        },
      }),
      isLoading: false,
      isError: false,
    });
    renderView();
    // Escritorio y celular: ningún buscador ni filtro de Pagos / Registro / Asientos.
    expect(screen.queryByPlaceholderText("Buscar viajero o teléfono...")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Filtrar por pago")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Filtrar por registro")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/Este tour fue cancelado y sus reservas ya no están activas/),
    ).toHaveLength(2);
  });

  it("tour operable: buscador visible en escritorio y celular", () => {
    renderView();
    expect(screen.getAllByPlaceholderText("Buscar viajero o teléfono...")).toHaveLength(2);
    expect(screen.getAllByLabelText("Filtrar por pago")).toHaveLength(2);
    expect(screen.getAllByLabelText("Filtrar por registro")).toHaveLength(2);
  });

  describe("pestaña Hospedaje", () => {
    const multiDay = (overrides: Partial<TourDashboardOutput> = {}) =>
      dashboard({ returnDate: "2026-12-22", ...overrides });

    it("no aparece en un tour sin regreso o de un día", () => {
      renderView();
      expect(screen.queryByRole("tab", { name: /Hospedaje/ })).not.toBeInTheDocument();
      dashboardQuery.mockReturnValue({
        data: dashboard({ returnDate: "2026-12-20" }),
        isLoading: false,
        isError: false,
      });
      renderView();
      expect(screen.queryByRole("tab", { name: /Hospedaje/ })).not.toBeInTheDocument();
    });

    it("aparece en un tour de varios días sin insignia mientras no hay hoteles y abre el estado vacío", async () => {
      lodgingHotels = [];
      dashboardQuery.mockReturnValue({ data: multiDay(), isLoading: false, isError: false });
      renderView();
      const tab = screen.getAllByRole("tab", { name: /Hospedaje/ })[0];
      expect(tab).not.toHaveTextContent("pendientes");
      await userEvent.click(tab);
      expect(
        screen.getAllByText("Aún no hay hospedaje configurado para este tour").length,
      ).toBeGreaterThan(0);
    });

    it("con al menos un hotel muestra la insignia de pendientes", () => {
      lodgingHotels = [makeHotel([makeRoom("r1")])];
      dashboardQuery.mockReturnValue({ data: multiDay(), isLoading: false, isError: false });
      renderView();
      expect(screen.getAllByRole("tab", { name: /Hospedaje/ })[0]).toHaveTextContent(
        "3 pendientes",
      );
      lodgingHotels = [];
    });

    it("sin pasajeros no muestra el badge", () => {
      dashboardQuery.mockReturnValue({
        data: multiDay({ travelers: [] }),
        isLoading: false,
        isError: false,
      });
      renderView();
      expect(screen.getAllByRole("tab", { name: /Hospedaje/ })[0]).not.toHaveTextContent(
        "pendientes",
      );
    });
  });
});
