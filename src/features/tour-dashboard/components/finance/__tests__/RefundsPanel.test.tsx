import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RefundsPanel } from "../RefundsPanel";
import { PaymentModalProvider } from "../PaymentModalProvider";
import type { RefundRowOutput } from "../../../schemas/tour-dashboard.schema";

vi.mock("@/features/tour-dashboard/hooks/usePayments", () => ({
  useCreatePayment: () => ({ mutate: vi.fn(), isPending: false }),
}));

let seq = 0;
const row = (overrides: Partial<RefundRowOutput> = {}): RefundRowOutput => {
  seq += 1;
  const id = String(seq).padStart(12, "0");
  return {
    bookingId: `11111111-1111-4111-8111-${id}`,
    travelerId: `22222222-2222-4222-8222-${id}`,
    fullName: `Viajero ${seq}`,
    whatsapp: "+522281234567",
    groupSize: 1,
    paidAmount: 1000,
    retainedAmount: 0,
    refundedAmount: 0,
    refundableAmount: 1000,
    refundStatus: "PENDING",
    payments: [],
    ...overrides,
  };
};

const renderPanel = (refunds: RefundRowOutput[]) =>
  render(
    <PaymentModalProvider tourId="t1" tourCurrency="MXN">
      <RefundsPanel currency="MXN" refunds={refunds} canRegisterRefunds />
    </PaymentModalProvider>,
  );

describe("RefundsPanel", () => {
  it("1 pendiente: singular, aclaración, iniciales e importe por devolver", () => {
    renderPanel([row({ fullName: "Ana Torres" })]);
    expect(screen.getByText(/^1 reembolso pendiente:/)).toBeInTheDocument();
    expect(
      screen.getByText("Solo se muestran las reservas en las que hubo abonos registrados."),
    ).toBeInTheDocument();
    expect(screen.getByText("AT")).toBeInTheDocument();
    expect(screen.queryByText("Titular")).toBeNull();
    expect(screen.getByRole("button", { name: /Ana Torres/ })).toHaveTextContent(
      "$1,000.00 MXNPor reembolsar",
    );
  });

  it("varios pendientes: plural y suma", () => {
    renderPanel([row(), row({ paidAmount: 500, refundableAmount: 500 })]);
    expect(screen.getByText(/^2 reembolsos pendientes:/)).toHaveTextContent("$1,500.00 MXN");
  });

  it("sin pendientes: todos registrados", () => {
    renderPanel([
      row({ refundedAmount: 1000, refundableAmount: 0, refundStatus: "COMPLETED" }),
      row({ retainedAmount: 1000, refundableAmount: 0, refundStatus: "NONE" }),
    ]);
    expect(screen.getByText("Todos los reembolsos están registrados")).toBeInTheDocument();
    const [completed, retained] = screen.getAllByRole("listitem");
    // Siempre hay importe a la derecha: lo reembolsado o $0.00 si todo quedó retenido.
    expect(completed).toHaveTextContent("$1,000.00 MXNReembolsado");
    expect(retained).toHaveTextContent("$0.00 MXNRetenido");
  });
});

describe("RefundDrawer", () => {
  const summaryLabels = () =>
    within(screen.getByRole("dialog"))
      .getAllByRole("term")
      .map((el) => el.textContent);

  it("sin retención: tarjeta principal + Abonado y Devuelto", async () => {
    const user = userEvent.setup();
    renderPanel([row({ fullName: "Ana Torres" })]);
    await user.click(screen.getByText("Ana Torres"));
    expect(summaryLabels()).toEqual(["Saldo por devolver", "Abonado", "Devuelto"]);
    expect(screen.getByText("Saldo por devolver").nextSibling).toHaveTextContent("$1,000.00 MXN");
    expect(screen.getByRole("button", { name: /Registrar devolución/ })).toBeInTheDocument();
  });

  it("con retención: tres columnas con Retenido", async () => {
    const user = userEvent.setup();
    renderPanel([
      row({
        fullName: "Ana Torres",
        paidAmount: 1500,
        retainedAmount: 500,
        refundableAmount: 1000,
      }),
    ]);
    await user.click(screen.getByText("Ana Torres"));
    expect(summaryLabels()).toEqual(["Saldo por devolver", "Abonado", "Retenido", "Devuelto"]);
  });

  it("historial: distingue abono de devolución con su signo", async () => {
    const user = userEvent.setup();
    const base = {
      method: "TRANSFER" as const,
      createdAt: "2026-11-20T10:00:00.000Z",
      amountUSD: null,
      amountMXN: null,
    };
    renderPanel([
      row({
        fullName: "Ana Torres",
        refundedAmount: 400,
        refundableAmount: 600,
        payments: [
          { ...base, id: "33333333-3333-4333-8333-000000000001", amount: 1000, type: "PAYMENT" },
          { ...base, id: "33333333-3333-4333-8333-000000000002", amount: -400, type: "REFUND" },
        ],
      }),
    ]);
    await user.click(screen.getByText("Ana Torres"));
    expect(screen.getByText("Abono", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Devolución", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("+$1,000.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("−$400.00 MXN")).toBeInTheDocument();
  });

  it("todo retenido (sin devolución): no dice «reembolso completo»", async () => {
    const user = userEvent.setup();
    renderPanel([
      row({
        fullName: "Ana Torres",
        paidAmount: 500,
        retainedAmount: 500,
        refundableAmount: 0,
        refundStatus: "NONE",
      }),
    ]);
    await user.click(screen.getByText("Ana Torres"));
    expect(screen.queryByText(/Reembolso completo/)).not.toBeInTheDocument();
    expect(screen.getByText(/corresponde a retenciones por bajas anteriores/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Registrar devolución/ })).not.toBeInTheDocument();
  });
});
