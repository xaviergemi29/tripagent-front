import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "../PasswordInput";
import { PasswordStrengthMeter } from "../PasswordStrengthMeter";

describe("PasswordInput", () => {
  it("alterna entre ocultar y mostrar con su aria-label", async () => {
    const user = userEvent.setup();
    render(<PasswordInput aria-label="Clave" autoComplete="new-password" />);
    const input = screen.getByLabelText("Clave");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "new-password");

    await user.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(input).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
    expect(input).toHaveAttribute("type", "password");
  });
});

describe("PasswordStrengthMeter", () => {
  it("no muestra texto con el campo vacío y anuncia el nivel en una región en vivo", () => {
    const { container, rerender } = render(<PasswordStrengthMeter password="  " />);
    expect(container).toHaveTextContent("");
    expect(container.querySelector("[aria-live='polite']")).not.toBeNull();

    rerender(<PasswordStrengthMeter password="12345678" />);
    expect(screen.getByText("Débil")).toBeInTheDocument();
    rerender(<PasswordStrengthMeter password="secreta123" />);
    expect(screen.getByText("Aceptable")).toBeInTheDocument();
    rerender(<PasswordStrengthMeter password="mi viaje a oaxaca" />);
    expect(screen.getByText("Fuerte")).toBeInTheDocument();
  });
});
