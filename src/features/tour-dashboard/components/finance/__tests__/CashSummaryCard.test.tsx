import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CashSummaryCard } from "../CashSummaryCard";

const cashSummary = {
  seatObligations: 2000,
  retentionCharges: 150,
  paymentsIn: 1800,
  refundsOut: 300,
  netCollected: 1500,
  mxn: { retentionCharges: 2900, paymentsIn: 34800, refundsOut: 5800, netCollected: 29000 },
};

describe("CashSummaryCard (corte de caja del tour)", () => {
  it("separa obligaciones de la caja y muestra el neto cobrado en el resumen", () => {
    render(<CashSummaryCard cashSummary={cashSummary} currency="MXN" />);
    const card = screen.getByRole("group", { name: "Corte de caja" });
    expect(card).toHaveTextContent("Neto cobrado:$1,500.00 MXN");
    const obligations = within(card).getByRole("table", { name: /^Ventas y retenciones/ });
    expect(obligations).toHaveTextContent("Lo que corresponde cobrar por lugares y penalizaciones");
    expect(obligations).toHaveTextContent("Lugares vendidos$2,000.00 MXN");
    expect(obligations).toHaveTextContent("Retenciones$150.00 MXN");
    const cash = within(card).getByRole("table", { name: /^Dinero en caja/ });
    expect(cash).toHaveTextContent("Entradas y salidas reales en tus cuentas");
    expect(cash).toHaveTextContent("Abonos recibidos+$1,800.00 MXN");
    expect(cash).toHaveTextContent("Devoluciones−$300.00 MXN");
    // En MXN no hay columna de pesos.
    expect(within(cash).queryByText("MXN", { selector: "th" })).toBeNull();
  });

  it("tour en USD: agrega la columna de equivalentes en pesos", () => {
    render(<CashSummaryCard cashSummary={cashSummary} currency="USD" />);
    const cash = screen.getByRole("table", { name: /^Dinero en caja/ });
    expect(within(cash).getByText("MXN", { selector: "th" })).toBeInTheDocument();
    expect(cash).toHaveTextContent("+$1,800.00 USD$34,800.00 MXN");
  });

  it("plegado por defecto; abierto con defaultOpen", () => {
    const { unmount } = render(<CashSummaryCard cashSummary={cashSummary} currency="MXN" />);
    expect(screen.getByRole("group", { name: "Corte de caja" })).not.toHaveAttribute("open");
    unmount();
    render(<CashSummaryCard cashSummary={cashSummary} currency="MXN" defaultOpen />);
    expect(screen.getByRole("group", { name: "Corte de caja" })).toHaveAttribute("open");
  });

  it("sin cashSummary (respuesta anterior) no dibuja nada", () => {
    const { container } = render(<CashSummaryCard currency="MXN" />);
    expect(container).toBeEmptyDOMElement();
  });
});
