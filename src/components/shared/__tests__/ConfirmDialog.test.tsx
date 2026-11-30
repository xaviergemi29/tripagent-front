import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../ConfirmDialog";

const baseProps = {
  isOpen: true,
  onOpenChange: vi.fn(),
  title: "Título",
  description: "Descripción",
  onConfirm: vi.fn(),
};

describe("ConfirmDialog", () => {
  it("acepta una descripción JSX sin anidar bloques dentro de un <p>", () => {
    render(
      <ConfirmDialog
        {...baseProps}
        description={
          <span className="block">
            Hola <strong>Ana</strong>
          </span>
        }
      />,
    );
    const container = document.querySelector('[data-slot="alert-dialog-description"]');
    expect(container?.tagName).toBe("DIV");
    expect(container?.querySelector("strong")?.textContent).toBe("Ana");
  });

  it("con confirmVariant indigo pinta el botón de confirmar en índigo", () => {
    render(<ConfirmDialog {...baseProps} confirmVariant="indigo" confirmText="Seguir" />);
    const confirm = screen.getByRole("button", { name: "Seguir" });
    expect(confirm).toHaveClass("bg-indigo-600", "text-white", "h-11");
    // El color base del Button (negro) no debe convivir con el índigo ni con la altura táctil.
    expect(confirm).not.toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveClass("h-11");
  });

  it("por defecto no aplica estilos de variante", () => {
    render(<ConfirmDialog {...baseProps} confirmText="Seguir" />);
    expect(screen.getByRole("button", { name: "Seguir" })).not.toHaveClass("bg-indigo-600");
  });

  it("isDestructive conserva el estilo destructivo", () => {
    render(<ConfirmDialog {...baseProps} isDestructive confirmText="Borrar" />);
    expect(screen.getByRole("button", { name: "Borrar" })).toHaveClass("bg-destructive");
  });

  it("deshabilita cancelar y confirmar mientras isLoading", async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog {...baseProps} onConfirm={onConfirm} isLoading />);
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    const confirm = screen.getByRole("button", { name: "Guardando…" });
    expect(confirm).toBeDisabled();
    await userEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("dibuja el ícono junto al título", () => {
    render(<ConfirmDialog {...baseProps} icon={<svg data-testid="icono" />} />);
    const icon = screen.getByTestId("icono");
    expect(icon.parentElement).toHaveAttribute("aria-hidden", "true");
    expect(icon.parentElement).toHaveClass("bg-amber-50");
  });

  it("el encabezado y la descripción se alinean a la izquierda también en móvil", () => {
    render(<ConfirmDialog {...baseProps} icon={<span>!</span>} description="Detalle" />);
    const header = document.querySelector('[data-slot="alert-dialog-header"]');
    expect(header).toHaveClass("text-left", "place-items-start");
    expect(header).not.toHaveClass("text-center", "place-items-center");
    expect(document.querySelector('[data-slot="alert-dialog-description"]')).toHaveClass(
      "text-left",
    );
  });
});
