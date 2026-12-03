import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MobileKpiCards } from "../MobileKpiCards";
import { TourDashboardHeader } from "../../header/TourDashboardHeader";

const finance = {
  collected: 1000,
  activePendingBalance: 500,
  projectedTotal: 5000,
  hasActiveBookings: true,
};
const logistics = { total: 4, assigned: 3, unassigned: 1 };

const renderMobile = (
  occupancy: { max: number; current: number },
  props: { requiresSeats?: boolean } = {},
) =>
  render(
    <MobileKpiCards
      metrics={{ occupancy, logistics }}
      finance={finance}
      currency="MXN"
      {...props}
    />,
  );

describe("MobileKpiCards", () => {
  it("sin vehículo: aviso para fijar cupo, sin emojis", () => {
    renderMobile({ max: 0, current: 0 });
    expect(screen.getByText("Asigna un vehículo para fijar cupo")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/⚠️|📞/u);
  });

  it("cupo lleno: 100 % vendido con el semáforo en rojo", () => {
    renderMobile({ max: 10, current: 10 });
    expect(screen.getByText("Cupo completo (100 % vendido)")).toBeInTheDocument();
    expect(screen.getByText("100 %")).toHaveClass("text-red-700");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("sobreventa: no muestra lugares negativos", () => {
    renderMobile({ max: 10, current: 12 });
    expect(screen.getByText("Cupo completo · 2 lugares excedidos")).toBeInTheDocument();
    expect(screen.queryByText(/-\d+ lugares/)).not.toBeInTheDocument();
  });

  it("ocupación media en esmeralda y lugares en singular", () => {
    renderMobile({ max: 10, current: 9 });
    expect(screen.getByText("90 %")).toHaveClass("text-emerald-700");
    expect(screen.getByText("1 lugar libre para vender")).toBeInTheDocument();
  });

  it("con transporte: KPI de asientos homologado", () => {
    renderMobile({ max: 10, current: 4 });
    expect(screen.getByText("Asignación de asientos")).toBeInTheDocument();
    expect(screen.getByText("Falta 1 por asignar")).toBeInTheDocument();
  });

  it("tour sin transporte: oculta el KPI de asientos", () => {
    renderMobile({ max: 10, current: 4 }, { requiresSeats: false });
    expect(screen.queryByText("Asignación de asientos")).not.toBeInTheDocument();
    expect(screen.queryByText(/por asignar/)).not.toBeInTheDocument();
  });
});

describe("TourDashboardHeader: mismos KPI que el celular", () => {
  const renderHeader = (props: Partial<Parameters<typeof TourDashboardHeader>[0]> = {}) =>
    render(
      <TourDashboardHeader
        title="Huasteca"
        departureDateTime="2026-12-20"
        currency="MXN"
        metrics={
          {
            occupancy: { max: 10, current: 12 },
            logistics,
            revenue: { collected: 1000, projected: 5000 },
          } as never
        }
        finance={finance}
        logistics={logistics}
        {...props}
      />,
    );

  it("sobreventa sin cifras negativas y asientos con concordancia", () => {
    renderHeader();
    expect(screen.getByText("Cupo completo · 2 lugares excedidos")).toBeInTheDocument();
    expect(screen.getByText("Falta 1 por asignar")).toBeInTheDocument();
  });

  it("sin transporte: dos columnas y sin KPI de asientos", () => {
    renderHeader({ requiresSeats: false });
    expect(screen.queryByText("Asignación de asientos")).not.toBeInTheDocument();
    expect(screen.getByText("Ocupación & cupos").closest("[data-tour]")).toHaveClass(
      "md:grid-cols-2",
    );
  });

  it("«Inscribir viajero» sin lugares: deshabilitado y con el motivo accesible", () => {
    renderHeader({ onEnrollTraveler: () => {}, isEnrollmentFull: true });
    expect(screen.getByRole("button", { name: "Inscribir viajero" })).toBeDisabled();
    expect(
      screen.getByLabelText("Inscribir viajero: El tour no tiene lugares disponibles"),
    ).toBeInTheDocument();
  });
});
