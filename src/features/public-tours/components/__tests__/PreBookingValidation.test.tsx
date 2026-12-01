import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { PreBookingDialog } from "../PreBookingDialog";

// OBS-040: validación progresiva. Sin rojo al abrir; los errores aparecen al tocar cada campo y el
// botón queda deshabilitado hasta que el formulario sea válido (RB-PUB-004).

vi.mock("@/lib/api-client", () => ({ apiClient: { post: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function renderDialog() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PreBookingDialog
        tourId="tour-1"
        tourTitle="Zacatlán de las manzanas"
        tourDepartureDate="2026-12-12"
        availableSeats={5}
        agencyPhone="+522281234567"
        open
        onOpenChange={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

const submit = () => screen.getByRole("button", { name: /Enviar solicitud/ });

describe("Iniciar Reserva: validación progresiva", () => {
  it("abre sin errores y con 'Enviar solicitud' deshabilitado", () => {
    renderDialog();
    expect(screen.queryByText(/Escribe tu nombre/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ingresa tu WhatsApp/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo")).toHaveAttribute("aria-invalid", "false");
    expect(submit()).toBeDisabled();
  });

  it("marca el error de un campo al tocarlo y salir sin completarlo", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.type(screen.getByLabelText("Nombre completo"), "Ma");
    await user.tab();

    expect(
      await screen.findByText(/Escribe tu nombre \(mínimo 3 caracteres\)/),
    ).toBeInTheDocument();
    // Los demás campos intactos no se marcan.
    expect(screen.queryByText(/Ingresa tu WhatsApp/)).not.toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it("la casilla de mayoría de edad explica su error y, al completar todo, se habilita el envío", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.type(screen.getByLabelText("Nombre completo"), "Mariana Ruiz");
    await user.type(screen.getByLabelText("WhatsApp"), "2281234567");

    const declaration = screen.getByRole("checkbox", { name: /Declaro ser mayor de 18 años/ });
    await user.click(declaration);
    await user.click(declaration); // la desmarca: el error se explica junto a la casilla
    await user.tab(); // al salir de la casilla se valida
    expect(await screen.findByText(/Debes declarar que eres mayor de 18 años/)).toBeInTheDocument();
    expect(submit()).toBeDisabled();

    await user.click(declaration);
    expect(screen.queryByText(/Debes declarar que eres mayor de 18 años/)).not.toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });
});
