import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StaffShareDialog } from "../header/StaffShareDialog";
import { buildStaffShareUrl } from "@/shared/utils/share-links.util";

const generate = vi.fn();
const revoke = vi.fn();
const copy = vi.fn<(text: string) => Promise<boolean>>(async () => true);
vi.mock("../../hooks/useStaffShare", () => ({
  useGenerateStaffShare: () => ({ mutate: generate, isPending: false }),
  useRevokeStaffShare: () => ({ mutate: revoke, isPending: false }),
}));
vi.mock("@/shared/utils/clipboard", () => ({ copyToClipboard: (text: string) => copy(text) }));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => toastSuccess(m), error: vi.fn() } }));

const link = {
  token: "tok-123",
  pin: "4821",
  expiresAt: "2026-12-16T05:59:00.000Z",
  isExpired: false,
};

const renderDialog = (props: Partial<Parameters<typeof StaffShareDialog>[0]> = {}) =>
  render(
    <StaffShareDialog
      tourId="t1"
      tourTitle="Huasteca"
      departureDate="2026-12-14T00:00:00.000Z"
      staffShare={null}
      canManage
      open
      onOpenChange={() => {}}
      {...props}
    />,
  );

beforeEach(() => vi.clearAllMocks());

describe("buildStaffShareUrl", () => {
  it("arma /s/<token> con el origen actual", () => {
    expect(buildStaffShareUrl("abc")).toBe(`${window.location.origin}/s/abc`);
  });
});

describe("StaffShareDialog", () => {
  it("sin enlace explica qué ve el staff y genera", async () => {
    const user = userEvent.setup();
    renderDialog();
    expect(
      screen.getByRole("heading", { name: "Lista de abordaje para coordinador" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/contactar pasajeros sin crear cuenta/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Generar enlace/ }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("con enlace muestra URL y vigencia, copia y arma WhatsApp sin teléfono", async () => {
    const user = userEvent.setup();
    renderDialog({ staffShare: link });
    const url = buildStaffShareUrl("tok-123");

    expect(screen.getByLabelText("Enlace para staff")).toHaveValue(url);
    expect(screen.getByText(/Vigente hasta 15 de diciembre de 2026/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copiar enlace" }));
    expect(copy).toHaveBeenCalledWith(url);

    const wa = screen.getByRole("link", { name: /Enviar por WhatsApp/ });
    expect(wa.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(wa.getAttribute("href") ?? "")).toBe(
      `https://wa.me/?text=Hola, te comparto la lista de abordaje y el croquis de *Huasteca* (Lunes, 14 de diciembre):\n\nEnlace: ${url}\nPIN de acceso: *4821*`,
    );
    expect(screen.getByRole("link", { name: /Abrir enlace/ })).toHaveAttribute("href", url);
  });

  it("destaca el PIN, lo copia y explica las reglas de acceso de 48 h", async () => {
    const user = userEvent.setup();
    renderDialog({ staffShare: link });

    expect(screen.getByText("4821")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Copiar PIN/ }));
    expect(copy).toHaveBeenCalledWith("4821");
    expect(toastSuccess).toHaveBeenCalledWith("PIN copiado");

    expect(screen.getByText(/¿Cómo funciona el PIN\?/)).toBeInTheDocument();
    expect(screen.getByText(/acceso queda guardado por 48 horas/)).toBeInTheDocument();
    expect(
      screen.getByText(/si regeneras el enlace, tendrá que escribir el nuevo PIN/),
    ).toBeInTheDocument();
  });

  it("un enlace anterior al PIN pide regenerar y no deja copiar ni enviar", async () => {
    const user = userEvent.setup();
    renderDialog({ staffShare: { ...link, pin: null } });

    expect(screen.getByRole("alert")).toHaveTextContent(/antes de activar el PIN de seguridad/);
    expect(screen.getByRole("alert")).toHaveTextContent("«Regenerar enlace»");
    expect(screen.queryByLabelText("Enlace para staff")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Copiar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Enviar por WhatsApp/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Regenerar enlace/ }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("un enlace anterior al PIN en Solo Lectura solo muestra el aviso", () => {
    renderDialog({ staffShare: { ...link, pin: null }, canManage: false });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Pide a un administrador que lo regenere para habilitar el acceso.",
    );
    expect(screen.queryByRole("button", { name: /Regenerar enlace/ })).not.toBeInTheDocument();
  });

  it("regenerar y desactivar piden confirmación", async () => {
    const user = userEvent.setup();
    renderDialog({ staffShare: link });

    await user.click(screen.getByRole("button", { name: /Regenerar enlace/ }));
    expect(
      screen.getByText(/El enlace y el PIN anteriores dejarán de funcionar/),
    ).toBeInTheDocument();
    expect(generate).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Regenerar" }));
    expect(generate).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /Desactivar enlace/ }));
    expect(revoke).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Desactivar" }));
    expect(revoke).toHaveBeenCalledTimes(1);
  });

  it("vencido: sin PIN ni botones de compartir; regenera directo si puede administrar", async () => {
    const user = userEvent.setup();
    renderDialog({ staffShare: { ...link, isExpired: true } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Este enlace venció y ya no permite ver la lista de abordaje ni el croquis. Regenéralo para compartir uno nuevo.",
    );
    expect(screen.queryByText("4821")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Copiar/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Enviar por WhatsApp|Abrir/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Desactivar enlace/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Regenerar enlace/ }));
    expect(generate).toHaveBeenCalledTimes(1); // sin ConfirmDialog
  });

  it("vencido en Solo Lectura pide a un administrador regenerarlo", () => {
    renderDialog({ staffShare: { ...link, isExpired: true }, canManage: false });
    expect(screen.getByRole("alert")).toHaveTextContent("Pide a un administrador que lo regenere.");
    expect(screen.queryByRole("button", { name: /Regenerar enlace/ })).not.toBeInTheDocument();
  });
});
