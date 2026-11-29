import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RegistrationFooter } from "../RegistrationFooter";

// Barra fija del registro del Magic Link (rediseño del 2026-11-19): el anticipo es la cifra
// principal y el total con el número de viajeros va como contexto. El botón conserva su handler y
// sus condiciones de deshabilitado.

const renderFooter = (props: Partial<Parameters<typeof RegistrationFooter>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <RegistrationFooter
      totalAmount={2000}
      depositAmount={500}
      currency="MXN"
      travelersCount={1}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return onSubmit;
};

describe("RegistrationFooter", () => {
  it("1 lugar: anticipo como cifra principal y «Total del viaje» debajo", () => {
    renderFooter();
    expect(screen.getByText("Anticipo hoy (1 lugar)")).toBeInTheDocument();
    expect(screen.getByText("$500.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("Total del viaje: $2,000.00 MXN")).toBeInTheDocument();
  });

  it("varios viajeros: plural en «lugares»", () => {
    renderFooter({ totalAmount: 4000, depositAmount: 1000, travelersCount: 2 });
    expect(screen.getByText("$1,000.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("Anticipo hoy (2 lugares)")).toBeInTheDocument();
    expect(screen.getByText("Total del viaje: $4,000.00 MXN")).toBeInTheDocument();
  });

  it("sin anticipo: la cifra principal es el total del viaje (no «Anticipo hoy $0.00»)", () => {
    renderFooter({ depositAmount: null, totalAmount: 3000, travelersCount: 3 });
    expect(screen.queryByText(/Anticipo hoy/)).not.toBeInTheDocument();
    expect(screen.getByText("Total del viaje")).toBeInTheDocument();
    expect(screen.getByText("$3,000.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("(3 viajeros)")).toBeInTheDocument();
  });

  it("respeta la moneda del tour", () => {
    renderFooter({ currency: "USD" });
    expect(screen.getByText("$500.00 USD")).toBeInTheDocument();
  });

  it("el botón envía y se deshabilita con el formulario inválido o mientras se procesa", async () => {
    const onSubmit = renderFooter();
    await userEvent.click(screen.getByRole("button", { name: /Completar Registro/ }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("formulario inválido: botón deshabilitado", () => {
    renderFooter({ disabled: true });
    expect(screen.getByRole("button", { name: /Completar Registro/ })).toBeDisabled();
  });

  it("enviando: muestra «Procesando...» y no se puede volver a enviar", () => {
    renderFooter({ isSubmitting: true });
    const button = screen.getByRole("button", { name: /Procesando/ });
    expect(button).toBeDisabled();
  });

  it("por defecto es una barra fija en todos los tamaños", () => {
    renderFooter();
    const bar = document.querySelector('[data-slot="registration-footer"]')!;
    expect(bar.className).toMatch(/(^| )fixed /);
    expect(bar.className).toMatch(/safe-area-inset-bottom/);
  });

  it("con botón apila resumen y CTA en celular; ningún monto se trunca", () => {
    renderFooter({ travelersCount: 2, totalAmount: 24000, depositAmount: 6000 });
    const bar = document.querySelector('[data-slot="registration-footer"]')!;
    expect(bar.firstElementChild!.className).toMatch(/flex-col.*sm:flex-row/);
    expect(bar.querySelector(".truncate")).toBeNull();
    const button = screen.getByRole("button", { name: /Completar Registro/ });
    expect(button.className).toMatch(/w-full/);
    expect(button.className).toMatch(/sm:w-auto/);
    expect(button.className).toMatch(/h-12/);
  });

  it("pasos intermedios: píldora de progreso sin botón y sin montos truncados", () => {
    renderFooter({ onSubmit: undefined, stepLabel: "Paso 2 de 4" });
    const bar = document.querySelector('[data-slot="registration-footer"]')!;
    expect(screen.getByText("Paso 2 de 4")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(bar.querySelector(".truncate")).toBeNull();
  });

  it("stickyOnMobile=false: en celular va al final del contenido y solo es fija desde md", () => {
    renderFooter({ stickyOnMobile: false });
    const bar = document.querySelector('[data-slot="registration-footer"]')!;
    expect(bar.className).not.toMatch(/(^| )fixed /);
    expect(bar.className).toMatch(/md:fixed/);
    expect(bar.className).toMatch(/md:pb-\[max\(0\.5rem,env\(safe-area-inset-bottom\)\)\]/);
  });
});
