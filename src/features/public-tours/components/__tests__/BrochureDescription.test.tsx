import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BROCHURE_DESCRIPTION_COLLAPSE_AT, BrochureDescription } from "../BrochureDescription";

describe("BrochureDescription ('Acerca de este viaje', OBS-016)", () => {
  it("muestra la descripción corta con sus saltos de línea y sin botón", () => {
    render(<BrochureDescription description={"Visita guiada.\nComida típica incluida."} />);
    expect(screen.getByRole("heading", { name: "Acerca de este viaje" })).toBeInTheDocument();
    const text = screen.getByText(/Visita guiada/);
    expect(text).toHaveClass("whitespace-pre-line");
    expect(text).toHaveTextContent("Comida típica incluida.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("recorta una descripción larga y alterna 'Leer más' / 'Ver menos'", async () => {
    const user = userEvent.setup();
    render(<BrochureDescription description={"x".repeat(BROCHURE_DESCRIPTION_COLLAPSE_AT + 50)} />);
    const text = document.getElementById("brochure-about-text")!;
    expect(text).toHaveClass("line-clamp-5");

    await user.click(screen.getByRole("button", { name: "Leer más" }));
    expect(text).not.toHaveClass("line-clamp-5");
    expect(screen.getByRole("button", { name: "Ver menos" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(text).toHaveClass("line-clamp-5");
  });

  it("sin descripción (null, vacía o solo espacios) no dibuja la sección", () => {
    const { container, rerender } = render(<BrochureDescription description={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<BrochureDescription description="   " />);
    expect(container).toBeEmptyDOMElement();
    rerender(<BrochureDescription />);
    expect(container).toBeEmptyDOMElement();
  });
});
