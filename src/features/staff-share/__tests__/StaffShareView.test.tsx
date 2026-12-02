import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StaffShareView } from "../components/StaffShareView";
import { buildGate, buildPayload } from "./staff-share.fixtures";

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
    patch: (...args: unknown[]) => patch(...args),
  },
}));
const { toast } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast }));

const STORAGE_KEY = "tripagent_staff_tok";
const FUTURE = "2099-01-01T00:00:00.000Z";
const PAST = "2020-01-01T00:00:00.000Z";
const inProgress = { tour: { ...buildPayload().tour, temporalStatus: "EN CURSO" } };

const storeAccess = (expiresAt = FUTURE) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ staffAccessToken: "acc-1", expiresAt }));

const renderView = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 0 } } });
  render(
    <QueryClientProvider client={queryClient}>
      <StaffShareView token="tok" gate={buildGate()} />
    </QueryClientProvider>,
  );
  return queryClient;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("StaffShareView: puerta del PIN", () => {
  it("sin acceso guardado pide el PIN y no carga pasajeros", () => {
    renderView();
    expect(screen.getByRole("heading", { name: "Ingresa el PIN de acceso" })).toBeInTheDocument();
    expect(screen.getByText(/guardado por 48 horas en este navegador/)).toBeInTheDocument();
    expect(screen.getByLabelText("PIN de acceso de 4 dígitos")).toHaveAttribute("maxlength", "4");
    expect(get).not.toHaveBeenCalled();
  });

  it("un PIN correcto guarda el acceso 48 h y abre la lista con X-Staff-Token", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ staffAccessToken: "acc-1", expiresAt: FUTURE });
    get.mockResolvedValue(buildPayload(inProgress));
    renderView();

    const submit = screen.getByRole("button", { name: /Ver lista de abordaje/ });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText("PIN de acceso de 4 dígitos"), "12a345");
    expect(screen.getByLabelText("PIN de acceso de 4 dígitos")).toHaveValue("1234");
    await user.click(submit);

    expect(post).toHaveBeenCalledWith("/public/staff-share/tok/verify-pin", { pin: "1234" });
    expect(await screen.findByText("Abordados: 0 de 3")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
      staffAccessToken: "acc-1",
      expiresAt: FUTURE,
    });
    expect(get).toHaveBeenCalledWith("/public/staff-share/tok", {
      headers: { "X-Staff-Token": "acc-1" },
    });
  });

  it("PIN incorrecto: mensaje en español dentro de la tarjeta y nada se guarda", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue({ status: 401, code: "STAFF_PIN_MISMATCH", message: "PIN incorrecto" });
    renderView();

    await user.type(screen.getByLabelText("PIN de acceso de 4 dígitos"), "0000");
    await user.click(screen.getByRole("button", { name: /Ver lista de abordaje/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("El PIN no es correcto");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("429 y 404 tienen su propio mensaje", async () => {
    const user = userEvent.setup();
    post.mockRejectedValueOnce({ status: 429, message: "x" });
    renderView();
    await user.type(screen.getByLabelText("PIN de acceso de 4 dígitos"), "1111");
    await user.click(screen.getByRole("button", { name: /Ver lista de abordaje/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Demasiados intentos");

    post.mockRejectedValueOnce({ status: 404, message: "x" });
    await user.type(screen.getByLabelText("PIN de acceso de 4 dígitos"), "2");
    await user.click(screen.getByRole("button", { name: /Ver lista de abordaje/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ya no está disponible");
  });
});

describe("StaffShareView: acceso guardado 48 h", () => {
  it("con acceso vigente entra directo, sin volver a pedir el PIN", async () => {
    storeAccess();
    get.mockResolvedValue(buildPayload(inProgress));
    renderView();
    expect(await screen.findByText("Abordados: 0 de 3")).toBeInTheDocument();
    expect(screen.queryByText("Ingresa el PIN de acceso")).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("un acceso vencido se descarta y se pide el PIN", () => {
    storeAccess(PAST);
    renderView();
    expect(screen.getByText("Ingresa el PIN de acceso")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("401 STAFF_TOKEN_INVALID: limpia el acceso y vuelve a la puerta con aviso (sin ir al login)", async () => {
    storeAccess();
    get.mockRejectedValue({ status: 401, code: "STAFF_TOKEN_INVALID", message: "x" });
    renderView();

    expect(
      await screen.findByText(
        "Tu acceso expiró o el enlace fue actualizado. Ingresa el PIN nuevamente.",
      ),
    ).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.getByText("Ingresa el PIN de acceso")).toBeInTheDocument();
  });
});

describe("StaffShareView: pase de lista en vivo", () => {
  it("marca de forma optimista con X-Staff-Token y permite Deshacer", async () => {
    const user = userEvent.setup();
    storeAccess();
    get.mockResolvedValue(buildPayload(inProgress));
    patch.mockImplementation(async (_url: string, body: { boarded: boolean }) => ({
      boardingKey: "key-marta",
      boardedAt: body.boarded ? "2026-12-14T12:30:00.000Z" : null,
    }));
    renderView();

    await user.click(await screen.findByRole("button", { name: "Marcar abordaje de Marta Gómez" }));
    expect(patch).toHaveBeenCalledWith(
      "/public/staff-share/tok/boarding/key-marta",
      { boarded: true },
      { headers: { "X-Staff-Token": "acc-1" } },
    );
    expect(await screen.findByText("Abordados: 1 de 3")).toBeInTheDocument();

    const [message, options] = toast.mock.calls[0]!;
    expect(message).toBe("Marta Gómez abordó");
    expect(options.duration).toBe(5000);
    expect(options.action.label).toBe("Deshacer");

    await act(async () => options.action.onClick());
    expect(patch).toHaveBeenLastCalledWith(
      "/public/staff-share/tok/boarding/key-marta",
      { boarded: false },
      { headers: { "X-Staff-Token": "acc-1" } },
    );
    await waitFor(() => expect(screen.getByText("Abordados: 0 de 3")).toBeInTheDocument());
  });

  it("un 404 durante el polling deja la lista, avisa y deshabilita el abordaje", async () => {
    storeAccess();
    get.mockResolvedValueOnce(buildPayload(inProgress));
    const queryClient = renderView();
    await screen.findByText("Abordados: 0 de 3");

    get.mockRejectedValue({ status: 404, message: "Este enlace no está disponible" });
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-share", "tok"] });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este enlace ya venció o fue reemplazado por uno nuevo.",
    );
    expect(screen.getByRole("button", { name: "Marcar abordaje de Marta Gómez" })).toBeDisabled();
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull(); // el 404 no borra el acceso
  });
});
