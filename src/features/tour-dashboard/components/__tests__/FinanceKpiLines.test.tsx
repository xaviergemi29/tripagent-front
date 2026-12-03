import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FinanceKpiLines } from "../finance/FinanceKpiLines";
import type { FinanceKpis } from "../../utils/finance-kpis.util";

const base: FinanceKpis = {
  collected: 5_000,
  activePendingBalance: 5_000,
  projectedTotal: 40_000,
  hasActiveBookings: true,
};

describe("FinanceKpiLines", () => {
  it("con saldo: «Te deben por cobrar» en ámbar y la proyección al 100 %", () => {
    render(<FinanceKpiLines finance={base} currency="MXN" />);
    const owed = screen.getByText("Te deben por cobrar: $5,000.00 MXN");
    expect(owed).toHaveClass("text-amber-700");
    expect(screen.getByText("Si llenas el tour (100%): $40,000.00 MXN")).toBeInTheDocument();
  });

  it("reservas liquidadas con asientos vacíos: «$0 por cobrar» en verde", () => {
    render(<FinanceKpiLines finance={{ ...base, activePendingBalance: 0 }} currency="MXN" />);
    expect(screen.getByText("Reservas actuales liquidadas ($0 por cobrar)")).toHaveClass(
      "text-emerald-600",
    );
    expect(screen.getByText(/Si llenas el tour \(100%\)/)).toBeInTheDocument();
  });

  it("sin reservas: «Aún sin reservas por cobrar» en gris", () => {
    render(
      <FinanceKpiLines
        finance={{ ...base, collected: 0, activePendingBalance: 0, hasActiveBookings: false }}
        currency="USD"
      />,
    );
    expect(screen.getByText("Aún sin reservas por cobrar")).toHaveClass("text-slate-500");
    expect(screen.getByText("Si llenas el tour (100%): $40,000.00 USD")).toBeInTheDocument();
  });

  it("en escritorio explica cada renglón con un Tooltip", async () => {
    const user = userEvent.setup();
    render(<FinanceKpiLines finance={base} currency="MXN" showHelp />);
    await user.hover(screen.getByText("Te deben por cobrar: $5,000.00 MXN"));
    expect(
      (await screen.findAllByText(/Saldo pendiente de liquidar de los viajeros/))[0],
    ).toBeInTheDocument();
  });
});
