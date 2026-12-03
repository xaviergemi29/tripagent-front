import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrochureUnavailable } from "../BrochureUnavailable";

describe("BrochureUnavailable", () => {
  it("explica que el viaje ya no está disponible y a dónde acudir", () => {
    render(<BrochureUnavailable />);
    expect(
      screen.getByRole("heading", { name: "Este viaje ya no está disponible" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/enlace personal que recibiste por WhatsApp/)).toBeInTheDocument();
    expect(screen.queryByText(/La excursión no fue encontrada/)).not.toBeInTheDocument();
  });
});
