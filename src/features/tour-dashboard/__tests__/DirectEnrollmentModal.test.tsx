import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { DirectEnrollmentModal } from "../components/passengers/DirectEnrollmentModal";
import { TOUR_DASHBOARD_KEYS } from "@/shared/api/query-keys";

// Aísla la red: la inscripción pasa por `apiClient.post`, la búsqueda por `lookupTraveler`.
const post = vi.fn();
vi.mock("@/lib/api-client", () => ({ apiClient: { post: (...args: unknown[]) => post(...args) } }));

const lookupTraveler = vi.fn();
vi.mock("@/features/travelers/hooks/useTravelers", () => ({
  useTravelerLookup: () => ({ lookupTraveler }),
}));

vi.mock("@/features/settings/hooks/useAgency", () => ({
  useAgency: () => ({ data: { phone: "+522281112222", phoneCountry: "MX" } }),
}));

const BOARDING_ID = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";
const tourState: {
  data: Record<string, unknown> | undefined;
  isError: boolean;
  refetch: () => void;
} = {
  refetch: vi.fn(),
  isError: false,
  data: {
    currency: "MXN",
    price: 1000,
    depositPerPerson: 200,
    boardingPoints: [{ id: BOARDING_ID, location: "Terminal Xalapa", time: "06:00" }],
  },
};
vi.mock("@/features/tours/hooks/useTours", () => ({
  useTourById: () => tourState,
}));

const TOUR_ID = "11111111-1111-4111-8111-111111111111";
const TRAVELER_ID = "22222222-2222-4222-8222-222222222222";
const COMPANION_ID = "33333333-3333-4333-8333-333333333333";

const response = (overrides: Record<string, unknown> = {}) => ({
  bookingId: "44444444-4444-4444-8444-444444444444",
  groupReference: "TRP-0001",
  status: "PENDING",
  paymentStatus: "PENDING",
  totalPassengers: 1,
  totalPrice: 1000,
  requiredDeposit: 200,
  currency: "MXN",
  token: "token-abc",
  availableSeats: 5,
  titular: { travelerId: TRAVELER_ID, fullName: "Carlos Pérez", boardingPoint: BOARDING_ID },
  companions: [],
  ...overrides,
});

function Wrapped() {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <DirectEnrollmentModal tourId={TOUR_ID} isOpen onClose={vi.fn()} freeSeatsCount={10} />
    </QueryClientProvider>
  );
}

function renderModal(freeSeatsCount = 10) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const onClose = vi.fn();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(
    <DirectEnrollmentModal
      tourId={TOUR_ID}
      isOpen
      onClose={onClose}
      freeSeatsCount={freeSeatsCount}
    />,
    { wrapper: Wrapper },
  );
  return { invalidate, onClose };
}

const byId = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No existe #${id}`);
  return element;
};

/** Llena Día / Mes / Año del selector de fecha de nacimiento cuyo día tiene `id`. */
function fillBirth(id: string, year: string, month: string, day: string) {
  fireEvent.change(byId(id), { target: { value: day } });
  fireEvent.change(byId(`${id}-month`), { target: { value: month } });
  fireEvent.change(byId(`${id}-year`), { target: { value: year } });
}

async function fillNewTitular(user: ReturnType<typeof userEvent.setup>) {
  await user.type(byId("de-titular-whatsapp"), "2281234567");
  await user.tab();
  await user.type(byId("de-titular-name"), "Carlos Pérez");
  fillBirth("de-titular-birth", "1990", "5", "10");
  // El punto de abordaje del titular se elige en el mismo paso (si el tour los usa).
  if (document.getElementById("de-titular-boarding")) {
    await user.selectOptions(byId("de-titular-boarding"), BOARDING_ID);
  }
}

const next = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /Siguiente/ }));

describe("DirectEnrollmentModal", () => {
  beforeEach(() => {
    post.mockReset();
    lookupTraveler.mockReset();
    lookupTraveler.mockResolvedValue(null);
    tourState.isError = false;
    tourState.data = {
      currency: "MXN",
      price: 1000,
      depositPerPerson: 200,
      boardingPoints: [{ id: BOARDING_ID, location: "Terminal Xalapa", time: "06:00" }],
    };
  });

  it("inscribe a un titular nuevo que viaja solo, avisa el éxito e invalida el Centro de Control", async () => {
    post.mockResolvedValue(response());
    const user = userEvent.setup();
    const { invalidate } = renderModal();

    await fillNewTitular(user);
    await next(user); // → Acompañantes (viaja solo por defecto)
    await screen.findByRole("radio", { name: /Viaja solo/ });
    await next(user); // → Confirmar
    expect(screen.getByText("Total del viaje")).toBeInTheDocument();
    // Nota de autorización del titular (sin casilla), antes de confirmar.
    expect(screen.getByText(/declaras contar con la autorización del titular/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aviso de Privacidad" })).toHaveAttribute(
      "href",
      "/privacidad#viajeros",
    );
    // El envío se ignora justo al llegar al paso (doble clic); luego sí se acepta.
    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(screen.getByRole("button", { name: /Confirmar inscripción/ }));

    expect(await screen.findByText("¡Viajeros inscritos en el tour!")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(`/bookings/${TOUR_ID}/direct-enrollment`, {
      titular: {
        fullName: "Carlos Pérez",
        whatsapp: "+522281234567",
        whatsappCountry: "MX",
        birthDate: "1990-05-10",
        boardingPoint: BOARDING_ID,
      },
      companions: [],
    });
    expect(screen.getByText("Pendiente de anticipo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Enviar enlace por WhatsApp/ })).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: TOUR_DASHBOARD_KEYS.detail(TOUR_ID) });
  });

  it("reutiliza a un viajero existente: autocompleta sus datos y los bloquea", async () => {
    lookupTraveler.mockResolvedValue({
      id: TRAVELER_ID,
      fullName: "Ana Torres",
      whatsappPhone: "+522281234567",
      whatsappCountry: "MX",
      email: "ana@correo.mx",
      birthDate: "1985-03-02",
      emergencyContactName: "",
      emergencyContactPhone: "",
      isEnrolledInTour: false,
    });
    tourState.data = { ...tourState.data, boardingPoints: [] };
    post.mockResolvedValue(
      response({
        titular: { travelerId: TRAVELER_ID, fullName: "Ana Torres", boardingPoint: null },
      }),
    );
    const user = userEvent.setup();
    renderModal();

    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();

    expect(await screen.findByText("Viajero encontrado", { selector: "p" })).toBeInTheDocument();
    // La tarjeta muestra lo guardado (con año y edad) y no se piden de nuevo esos datos.
    expect(screen.getByText("Ana Torres")).toBeInTheDocument();
    expect(screen.getByText(/Nació el .*1985/)).toBeInTheDocument();
    expect(screen.getByText("ana@correo.mx")).toBeInTheDocument();
    expect(document.getElementById("de-titular-name")).toBeNull();
    expect(document.getElementById("de-titular-birth")).toBeNull();
    expect(document.getElementById("de-titular-email")).toBeNull();
    // Sin emergencia guardada, ese bloque sí se ofrece.
    expect(screen.getByRole("button", { name: /Contacto de emergencia/ })).toBeInTheDocument();
    expect(lookupTraveler).toHaveBeenCalledWith("+522281234567", TOUR_ID);

    await next(user);
    await next(user);
    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(await screen.findByRole("button", { name: /Confirmar inscripción/ }));

    await screen.findByText("¡Viajeros inscritos en el tour!");
    const [, body] = post.mock.calls[0]!;
    // Sin puntos de abordaje en el tour: no se envía `boardingPoint`.
    expect(body.titular).toEqual({
      fullName: "Ana Torres",
      whatsapp: "+522281234567",
      whatsappCountry: "MX",
      birthDate: "1985-03-02",
      email: "ana@correo.mx",
    });
  });

  it("inscribe con acompañantes: adulto y menor heredan abordaje y emergencia, y respeta el tope de lugares", async () => {
    post.mockResolvedValue(
      response({
        totalPassengers: 3,
        companions: [
          {
            travelerId: COMPANION_ID,
            fullName: "Luis Pérez",
            passengerType: "ADULT",
            boardingPoint: BOARDING_ID,
          },
          {
            travelerId: TRAVELER_ID,
            fullName: "Mía Pérez",
            passengerType: "CHILD",
            boardingPoint: BOARDING_ID,
          },
        ],
      }),
    );
    const user = userEvent.setup();
    // 3 lugares libres → titular + 2 acompañantes como máximo.
    renderModal(3);

    await fillNewTitular(user);
    await user.click(screen.getByRole("button", { name: /Contacto de emergencia/ }));
    await user.type(byId("de-titular-emergency-name"), "María Pérez");
    await user.type(byId("de-titular-emergency-phone"), "2289876543");
    await next(user);

    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    // Acompañante 1: adulto.
    await user.type(byId("de-companion-0-whatsapp"), "2287654321");
    await user.type(byId("de-companion-0-name"), "Luis Pérez");
    fillBirth("de-companion-0-birth", "1992", "8", "15");
    // Acompañante 2: menor sin WhatsApp.
    await user.click(screen.getByRole("button", { name: /Agregar otro acompañante/ }));
    await user.click(screen.getAllByRole("radio", { name: "Menor" })[1]!);
    await user.type(byId("de-companion-1-name"), "Mía Pérez");
    fillBirth("de-companion-1-birth", "2016", "4", "20");
    // Tope alcanzado.
    expect(screen.getByRole("button", { name: /Agregar otro acompañante/ })).toBeDisabled();
    expect(screen.getAllByLabelText(/Usar el mismo contacto de emergencia/)).toHaveLength(2);
    // Cada acompañante hereda el abordaje del titular por defecto.
    expect(
      screen.getAllByRole("checkbox", { name: /mismo punto de abordaje que el titular/i }),
    ).toHaveLength(2);

    await next(user);
    expect(screen.getByText("Grupo (3)")).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(screen.getByRole("button", { name: /Confirmar inscripción/ }));
    await screen.findByText("¡Viajeros inscritos en el tour!");

    const [, body] = post.mock.calls[0]!;
    expect(body.titular).toMatchObject({
      emergencyContactName: "María Pérez",
      emergencyContactPhone: "+522289876543",
      emergencyContactCountry: "MX",
      boardingPoint: BOARDING_ID,
    });
    expect(body.companions).toEqual([
      {
        fullName: "Luis Pérez",
        passengerType: "ADULT",
        birthDate: "1992-08-15",
        whatsapp: "+522287654321",
        whatsappCountry: "MX",
        inheritTitularBoardingPoint: true,
        inheritTitularEmergencyContact: true,
      },
      {
        fullName: "Mía Pérez",
        passengerType: "CHILD",
        birthDate: "2016-04-20",
        inheritTitularBoardingPoint: true,
        inheritTitularEmergencyContact: true,
      },
    ]);
  });

  it("bloquea el avance cuando la persona ya está inscrita en el tour", async () => {
    lookupTraveler.mockResolvedValue({
      id: TRAVELER_ID,
      fullName: "Ana Torres",
      whatsappPhone: "+522281234567",
      whatsappCountry: "MX",
      email: null,
      birthDate: "1985-03-02",
      emergencyContactName: "",
      emergencyContactPhone: "",
      isEnrolledInTour: true,
    });
    const user = userEvent.setup();
    renderModal();

    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();

    expect(await screen.findByText("Esta persona ya tiene lugar en este tour")).toBeInTheDocument();
    await next(user);
    expect(
      await screen.findByText("Esta persona ya cuenta con un lugar activo en este tour"),
    ).toBeInTheDocument();
    // Sigue en el paso del titular.
    expect(screen.queryByRole("radio", { name: /Viaja solo/ })).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    [
      "CAPACITY_EXCEEDED",
      { status: 409, code: "CAPACITY_EXCEEDED", availableSeats: 1, message: "Capacidad excedida." },
      /solo quedan 1/,
    ],
    [
      "ALREADY_BOOKED",
      {
        status: 409,
        code: "ALREADY_BOOKED",
        message: "Ya cuenta con un lugar en este tour: Ana Torres.",
      },
      /Ya cuenta con un lugar en este tour: Ana Torres\./,
    ],
  ])("409 %s: avisa dentro del modal y conserva lo capturado", async (_name, apiError, message) => {
    post.mockRejectedValue(apiError);
    const user = userEvent.setup();
    renderModal();

    await fillNewTitular(user);
    await next(user);
    await next(user);
    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(screen.getByRole("button", { name: /Confirmar inscripción/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    // El modal sigue abierto en «Confirmar» y, al volver, los datos siguen ahí.
    expect(screen.getByRole("button", { name: /Confirmar inscripción/ })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /Anterior/ }));
    await user.click(screen.getByRole("button", { name: /Anterior/ }));
    expect(byId("de-titular-name")).toHaveValue("Carlos Pérez");
  });

  it("muestra un Skeleton mientras carga el tour y un error con reintento si falla", () => {
    tourState.data = undefined;
    const { unmount } = render(<Wrapped />);
    expect(document.querySelector("[aria-busy='true']")).not.toBeNull();
    expect(screen.getByText("Cargando el tour…")).toBeInTheDocument();
    unmount();

    tourState.isError = true;
    render(<Wrapped />);
    expect(document.body).toHaveTextContent(/No pudimos cargar la información del tour/);
    expect(screen.getByRole("button", { name: /Volver a intentar/ })).toBeInTheDocument();
  });

  it("avisa cuando el viajero es nuevo en la agencia", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();
    expect(
      await screen.findByText("Viajero nuevo en tu agencia. Completa sus datos para registrarlo."),
    ).toBeInTheDocument();
  });

  it("viajero encontrado: indica si faltan datos y, si ya está inscrito, lo explica", async () => {
    lookupTraveler.mockResolvedValue({
      id: TRAVELER_ID,
      fullName: "Ana Torres",
      whatsappPhone: "+522281234567",
      whatsappCountry: "MX",
      email: "ana@correo.mx",
      birthDate: "1985-03-02",
      emergencyContactName: "María",
      emergencyContactPhone: "+522289876543",
      emergencyContactCountry: "MX",
      isEnrolledInTour: true,
    });
    const user = userEvent.setup();
    renderModal();
    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();

    expect(await screen.findByText("Esta persona ya tiene lugar en este tour")).toBeInTheDocument();
    expect(
      screen.getByText(/ya está registrado en una reserva activa de este tour/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Emergencia: María/)).toBeInTheDocument();
  });

  it("viajero encontrado con datos completos lo indica en la tarjeta", async () => {
    lookupTraveler.mockResolvedValue({
      id: TRAVELER_ID,
      fullName: "Ana Torres",
      whatsappPhone: "+522281234567",
      whatsappCountry: "MX",
      email: "ana@correo.mx",
      birthDate: "1985-03-02",
      emergencyContactName: "María",
      emergencyContactPhone: "+522289876543",
      emergencyContactCountry: "MX",
      isEnrolledInTour: false,
    });
    const user = userEvent.setup();
    renderModal();
    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();
    expect(
      await screen.findByText("Sus datos ya están completos en tu directorio. Revisa y continúa."),
    ).toBeInTheDocument();
  });

  it("al cambiar un acompañante de Adulto a Menor limpia los errores de WhatsApp y correo", async () => {
    const user = userEvent.setup();
    renderModal();
    await fillNewTitular(user);
    await next(user);
    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    await user.type(byId("de-companion-0-name"), "Mía Pérez");
    // Adulto sin WhatsApp: «Siguiente» marca el error.
    await next(user);
    expect(await screen.findByText("El WhatsApp es obligatorio para adultos")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Menor" }));
    await waitFor(() =>
      expect(screen.queryByText("El WhatsApp es obligatorio para adultos")).not.toBeInTheDocument(),
    );
    expect(document.getElementById("de-companion-0-email")).toBeNull();
  });

  it("el punto del titular es obligatorio en el Paso 1; «Confirmar» lo resume y enfoca el error al fallar", async () => {
    post.mockRejectedValue({
      status: 409,
      code: "ALREADY_BOOKED",
      message: "Ya cuenta con un lugar.",
    });
    // Con varios puntos no hay uno elegido por defecto: sin elegir, el Paso 1 no avanza.
    tourState.data = {
      ...tourState.data,
      boardingPoints: [
        { id: BOARDING_ID, location: "Terminal Xalapa", time: "06:00" },
        { id: "5c1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6e", location: "Plaza Coatepec", time: "06:45" },
      ],
    };
    const user = userEvent.setup();
    renderModal();
    await user.type(byId("de-titular-whatsapp"), "2281234567");
    await user.tab();
    await user.type(byId("de-titular-name"), "Carlos Pérez");
    fillBirth("de-titular-birth", "1990", "5", "10");
    await next(user);
    expect(await screen.findByText("Elige el punto de abordaje")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Viaja solo/ })).not.toBeInTheDocument();

    await user.selectOptions(byId("de-titular-boarding"), BOARDING_ID);
    await next(user);
    await next(user);
    expect(await screen.findByText("Terminal Xalapa · 6:00 AM")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(screen.getByRole("button", { name: /Confirmar inscripción/ }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Ya cuenta con un lugar/);
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it("acompañante con contacto de emergencia guardado: desmarca «mismo del titular» y lo muestra", async () => {
    lookupTraveler.mockImplementation(async (phone: string) =>
      phone === "+522287654321"
        ? {
            id: COMPANION_ID,
            fullName: "Luis Pérez",
            whatsappPhone: "+522287654321",
            whatsappCountry: "MX",
            email: null,
            birthDate: "1992-08-15",
            emergencyContactName: "Rosa Pérez",
            emergencyContactPhone: "+522281110000",
            emergencyContactCountry: "MX",
            isEnrolledInTour: false,
          }
        : null,
    );
    const user = userEvent.setup();
    renderModal();
    await fillNewTitular(user);
    await next(user);
    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    expect(screen.getByRole("checkbox", { name: /mismo contacto de emergencia/ })).toBeChecked();

    await user.type(byId("de-companion-0-whatsapp"), "2287654321");
    await user.tab();

    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", { name: /mismo contacto de emergencia/ }),
      ).not.toBeChecked(),
    );
    expect(byId("de-companion-0-emergency-name")).toHaveValue("Rosa Pérez");
    expect(byId("de-companion-0-emergency-phone")).toHaveValue("2281110000");
  });

  it("un acompañante puede subir en un punto de abordaje distinto al del titular", async () => {
    const OTHER_ID = "5c1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6e";
    tourState.data = {
      ...tourState.data,
      boardingPoints: [
        { id: BOARDING_ID, location: "Terminal Xalapa", time: "06:00" },
        { id: OTHER_ID, location: "Plaza Coatepec", time: "06:45" },
      ],
    };
    post.mockResolvedValue(response({ totalPassengers: 2 }));
    const user = userEvent.setup();
    renderModal();

    await fillNewTitular(user);
    await next(user);
    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    await user.type(byId("de-companion-0-whatsapp"), "2287654321");
    await user.type(byId("de-companion-0-name"), "Luis Pérez");
    fillBirth("de-companion-0-birth", "1992", "8", "15");

    // Sin heredar, el punto es obligatorio.
    await user.click(
      screen.getByRole("checkbox", { name: /mismo punto de abordaje que el titular/i }),
    );
    await next(user);
    expect(await screen.findByText("Elige el punto de abordaje")).toBeInTheDocument();

    await user.selectOptions(byId("de-companion-0-boarding"), OTHER_ID);
    await next(user);
    expect(screen.getByText(/Plaza Coatepec · 6:45 AM/, { selector: "span" })).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 650));
    await user.click(screen.getByRole("button", { name: /Confirmar inscripción/ }));
    await screen.findByText("¡Viajeros inscritos en el tour!");

    const [, body] = post.mock.calls[0]!;
    expect(body.titular.boardingPoint).toBe(BOARDING_ID);
    expect(body.companions[0]).toMatchObject({ boardingPoint: OTHER_ID });
    expect(body.companions[0]).not.toHaveProperty("inheritTitularBoardingPoint");
  });

  it("con un solo punto de abordaje queda elegido por defecto", async () => {
    const user = userEvent.setup();
    renderModal();
    expect(byId("de-titular-boarding")).toHaveValue(BOARDING_ID);

    await next(user); // sin elegir nada, el titular ya cumple el punto
    expect(
      await screen.findByText(/Los datos del titular|Selecciona la fecha/),
    ).toBeInTheDocument();
  });

  it("acompañante encontrado que es menor: cambia a «Menor» y no marca error de edad", async () => {
    lookupTraveler.mockImplementation(async (phone: string) =>
      phone === "+522281564749"
        ? {
            id: COMPANION_ID,
            fullName: "Jazz Alejandra",
            whatsappPhone: "+522281564749",
            whatsappCountry: "MX",
            email: null,
            birthDate: "2013-06-13",
            emergencyContactName: "",
            emergencyContactPhone: "",
            isEnrolledInTour: false,
          }
        : null,
    );
    const user = userEvent.setup();
    renderModal();
    await fillNewTitular(user);
    await next(user);
    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    expect(screen.getByRole("radio", { name: "Adulto" })).toBeChecked();

    await user.type(byId("de-companion-0-whatsapp"), "2281564749");
    await user.tab();

    await waitFor(() => expect(screen.getByRole("radio", { name: "Menor" })).toBeChecked());
    expect(byId("de-companion-0-name")).toHaveValue("Jazz Alejandra");
    expect(screen.queryByText(/debe registrarse como/)).not.toBeInTheDocument();
  });

  it("mientras se busca a un acompañante muestra el skeleton y bloquea su formulario", async () => {
    let resolveLookup: (value: null) => void = () => {};
    lookupTraveler.mockImplementation((phone: string) =>
      phone === "+522287654321"
        ? new Promise((resolve) => (resolveLookup = resolve))
        : Promise.resolve(null),
    );
    const user = userEvent.setup();
    renderModal();
    await fillNewTitular(user);
    await next(user);
    await user.click(screen.getByRole("radio", { name: /Lleva acompañantes/ }));
    await user.type(byId("de-companion-0-whatsapp"), "2287654321");
    await user.tab();

    expect(await screen.findByRole("status", { name: "Buscando viajero" })).toBeInTheDocument();
    expect(byId("de-companion-0-name")).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Menor" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Siguiente/ })).toBeDisabled();

    resolveLookup(null);
    await waitFor(() => expect(byId("de-companion-0-name")).toBeEnabled());
    expect(screen.queryByRole("status", { name: "Buscando viajero" })).not.toBeInTheDocument();
  });
});
