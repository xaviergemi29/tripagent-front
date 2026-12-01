import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TourAssetSection } from "../form-sections/TourAssetSection";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const renderSection = (overrides: Partial<Parameters<typeof TourAssetSection>[0]> = {}) => {
  const setBrochureFile = vi.fn();
  const view = render(
    <TourAssetSection
      brochureFile={null}
      setBrochureFile={setBrochureFile}
      existingBrochure={null}
      setExistingBrochure={vi.fn()}
      isProcessing={false}
      {...overrides}
    />,
  );
  return { ...view, setBrochureFile };
};

describe("TourAssetSection: arrastrar y soltar", () => {
  it("al soltar un PDF lo adjunta y resalta la zona mientras se arrastra", () => {
    const { container, setBrochureFile } = renderSection();
    const zone = container.querySelector<HTMLElement>('[data-slot="card-content"]')!;
    const pdf = new File(["%PDF"], "itinerario.pdf", { type: "application/pdf" });

    fireEvent.dragOver(zone, { dataTransfer: { files: [pdf] } });
    expect(zone).toHaveClass("ring-indigo-400");
    fireEvent.drop(zone, { dataTransfer: { files: [pdf] } });

    expect(setBrochureFile).toHaveBeenCalledWith(pdf);
    expect(zone).not.toHaveClass("ring-indigo-400");
  });

  it("rechaza un archivo que no es PDF", () => {
    const { container, setBrochureFile } = renderSection();
    const zone = container.querySelector<HTMLElement>('[data-slot="card-content"]')!;
    const image = new File(["x"], "foto.png", { type: "image/png" });

    fireEvent.drop(zone, { dataTransfer: { files: [image] } });
    expect(setBrochureFile).not.toHaveBeenCalled();
  });

  it("con un PDF seleccionado muestra su nombre y tamaño en MB", () => {
    const pdf = new File([new Uint8Array(1024 * 1024)], "itinerario.pdf", {
      type: "application/pdf",
    });
    renderSection({ brochureFile: pdf });
    expect(screen.getByText("itinerario.pdf")).toBeInTheDocument();
    expect(screen.getByText("1.00 MB • Listo para subir")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar folleto PDF" })).toBeInTheDocument();
  });
});
