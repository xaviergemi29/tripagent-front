import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PoliciesConsentModal } from "../PoliciesConsentModal";

const renderModal = (policiesText: string | null) =>
  render(
    <PoliciesConsentModal
      isOpen
      onClose={vi.fn()}
      onAccept={vi.fn()}
      policiesText={policiesText}
      agencyName="Viajes Xalapa"
    />,
  );

describe("PoliciesConsentModal", () => {
  it("muestra solo las políticas de la agencia, sin enlace a un aviso externo", () => {
    renderModal("Anticipo no reembolsable.");
    expect(screen.getByText("Anticipo no reembolsable.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("sin políticas remite a la agencia, sin enlace", () => {
    renderModal(null);
    expect(screen.getByText(/Viajes Xalapa aún no ha publicado sus políticas/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
