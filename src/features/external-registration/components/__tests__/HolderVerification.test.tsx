import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PendingRegistrationView } from "../PendingRegistrationView";
import { COMPLETE_PREFILL } from "./registration.fixtures";

// Verificación del titular en el Magic Link: tarjeta en la página con el WhatsApp, sesión de 24 h
// en el navegador y regreso a la tarjeta cuando la API rechaza el token del titular.

const post = vi.fn();
vi.mock("@/lib/api-client", () => ({ apiClient: { post: (...args: unknown[]) => post(...args) } }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const createBooking = vi.fn();
vi.mock("../../hooks/useBookings", () => ({
  useCreateBooking: () => ({ mutateAsync: createBooking, isPending: false }),
}));
vi.mock("../../hooks/usePublicTravelerLookup", () => ({
  usePublicTravelerLookup: () => ({ lookupTraveler: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const STORAGE_KEY = "tripagent_holder_tok";
const HOUR = 60 * 60 * 1000;

const verified = (overrides: Record<string, unknown> = {}) => ({
  holderAccessToken: "holder-1",
  expiresAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  prefillData: COMPLETE_PREFILL,
  ...overrides,
});

const renderView = (overrides: Record<string, unknown> = {}) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <PendingRegistrationView
        token="tok"
        boardingPoints={[{ id: "bp-1", location: "Plaza Xalapeña", time: "06:00" }]}
        tourInfo={{
          title: "Huasteca",
          departureDateTime: "2026-12-20",
          currency: "MXN",
          reservedSeats: 2,
          priceTotalPerPassenger: 1500,
        }}
        agencyName="Viajes Xalapa"
        agencyPhone="+522281234500"
        agencyPhoneCountry="MX"
        holderHint={{ maskedName: "An* To****" }}
        {...overrides}
      />
    </QueryClientProvider>,
  );

const phoneInput = () => screen.getByLabelText("Tu número de WhatsApp");
const continueButton = () => screen.getByRole("button", { name: /Continuar al registro/ });
const card = () => screen.queryByRole("heading", { name: "¿Quién es el titular de esta reserva?" });

beforeEach(() => {
  localStorage.clear();
  post.mockReset();
  refresh.mockClear();
  createBooking.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Verificación del titular", () => {
  it("muestra la tarjeta inline con el nombre enmascarado, sin el nombre real ni el formulario", () => {
    renderView();
    expect(card()).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Paso 1 de 2")).toBeInTheDocument();
    expect(screen.getByText("An* To****")).toBeInTheDocument();
    expect(screen.queryByText("Ana Torres")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Nombre y Apellidos")).not.toBeInTheDocument();
    expect(screen.getByText(/Sesión recordada por 24 horas/)).toBeInTheDocument();
    expect(phoneInput()).toHaveAttribute("autocomplete", "tel");
    expect(phoneInput()).toHaveAttribute("inputmode", "tel");
    const help = screen.getByRole("link", { name: /Pide ayuda a Viajes Xalapa/ });
    expect(help.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/522281234500\?text=/);
  });

  it("sin nombre enmascarado omite la línea; sin teléfono de la agencia no ofrece ayuda por WhatsApp", () => {
    renderView({ holderHint: { maskedName: "" }, agencyPhone: null });
    expect(screen.queryByText(/Reservación a nombre de/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Pide ayuda/ })).not.toBeInTheDocument();
  });

  it("número correcto: guarda la sesión 24 h y abre el registro con el WhatsApp bloqueado", async () => {
    const user = userEvent.setup();
    let resolve: (value: unknown) => void = () => undefined;
    post.mockReturnValue(new Promise((done) => (resolve = done)));
    renderView();

    await user.type(phoneInput(), "2281234567");
    await user.click(continueButton());
    expect(post).toHaveBeenCalledWith("/magic-tokens/tok/verify-holder", {
      whatsappPhone: "+522281234567",
      whatsappCountry: "MX",
    });
    expect(screen.getByRole("button", { name: /Verificando/ })).toBeDisabled();
    // Antes del 200 no se ve ningún dato real del titular.
    expect(screen.queryByText("Ana Torres")).not.toBeInTheDocument();

    resolve(verified());
    expect(await screen.findByRole("heading", { name: /Paso 1 de 2/ })).toBeInTheDocument();
    expect(card()).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("Ana Torres");
    expect(screen.getByLabelText("Teléfono de WhatsApp")).toBeDisabled();
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    expect(stored).toMatchObject({ holderAccessToken: "holder-1", prefillData: COMPLETE_PREFILL });
  });

  it("401 HOLDER_MISMATCH: error claro bajo el campo, sin revelar el número; se quita al corregir", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue({
      status: 401,
      code: "HOLDER_MISMATCH",
      message:
        "El número no coincide con el titular de esta reserva. Verifica los dígitos o pide ayuda a la agencia.",
    });
    renderView();
    await user.type(phoneInput(), "2289998888");
    await user.click(continueButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(/no coincide con el titular/);
    expect(card()).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    await user.clear(phoneInput());
    await user.type(phoneInput(), "2281234567");
    expect(screen.queryByText(/no coincide con el titular/)).not.toBeInTheDocument();
  });

  it("429: muestra el aviso de la API", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue({
      status: 429,
      message: "Demasiados intentos. Vuelve a intentarlo en 10 minutos.",
    });
    renderView();
    await user.type(phoneInput(), "2281234567");
    await user.click(continueButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Demasiados intentos");
  });

  it("409 REGISTRATION_CLOSED: muestra el mensaje y recarga la vista", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue({
      status: 409,
      code: "REGISTRATION_CLOSED",
      message: "Esta reserva ya fue registrada.",
    });
    renderView();
    await user.type(phoneInput(), "2281234567");
    await user.click(continueButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("ya fue registrada");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("número incompleto: lo marca sin llamar a la API", async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(continueButton());
    expect(await screen.findByText("Escribe tu número de WhatsApp")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});

describe("Sesión recordada del titular", () => {
  it("con una sesión vigente abre directo el registro, sin volver a pedir el número", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...verified(), savedAt: Date.now() - 2 * HOUR }),
    );
    renderView();
    expect(card()).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("Ana Torres");
  });

  it("una sesión de más de 24 h (o vencida en la API) se descarta y vuelve la tarjeta", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...verified(), savedAt: Date.now() - 25 * HOUR }),
    );
    renderView();
    expect(card()).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...verified({ expiresAt: new Date(Date.now() - 1000).toISOString() }),
        savedAt: Date.now(),
      }),
    );
    renderView();
    expect(
      screen.getAllByRole("heading", { name: "¿Quién es el titular de esta reserva?" }),
    ).toHaveLength(2);
  });

  it("una sesión dañada no rompe la página", () => {
    localStorage.setItem(STORAGE_KEY, "{no es json");
    renderView();
    expect(card()).toBeInTheDocument();
  });

  it("401 HOLDER_TOKEN_INVALID del registro: borra la sesión y vuelve a la tarjeta", async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...verified(), savedAt: Date.now() }));
    createBooking.mockRejectedValue({
      status: 401,
      code: "HOLDER_TOKEN_INVALID",
      message: "Tu sesión de verificación expiró. Vuelve a confirmar tu número de WhatsApp.",
    });
    renderView({
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 1 },
    });

    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    await user.click(
      screen.getByRole("checkbox", { name: /Declaro ser mayor de edad/, hidden: true }),
    );
    await user.click(screen.getByRole("button", { name: /Completar Registro/ }));

    await waitFor(() => expect(card()).toBeInTheDocument());
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(createBooking.mock.calls[0]![0]).toMatchObject({ holderAccessToken: "holder-1" });
  });

  it("registro exitoso: borra la sesión y el borrador sin volver a mostrar la tarjeta", async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...verified(), savedAt: Date.now() }));
    createBooking.mockResolvedValue({});
    renderView({
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 1 },
    });

    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    await user.click(
      screen.getByRole("checkbox", { name: /Declaro ser mayor de edad/, hidden: true }),
    );
    await user.click(screen.getByRole("button", { name: /Completar Registro/ }));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem("tripagent_registration_draft_tok")).toBeNull();
    expect(card()).not.toBeInTheDocument();
  });
});
