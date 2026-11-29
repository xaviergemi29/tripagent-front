import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PartialPaymentView } from "../../PartialPaymentView";
import type { PartialPaymentViewProps } from "../types";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const BBVA = {
  bankName: "BBVA",
  accountHolder: "Bruji Tours SA",
  clabeNumber: "012180001234567891",
  cardNumber: null,
};

/** Payload de PARTIAL_PAYMENT (`GET /magic-tokens/:token/validate`) con ajustes por caso. */
const renderView = (overrides: Partial<PartialPaymentViewProps> = {}) =>
  render(
    <PartialPaymentView
      bookingId="booking-1"
      bookingStatus="CONFIRMED"
      tourInfo={{ title: "Zacatlán", departureDateTime: "2026-12-14", currency: "MXN" }}
      groupSize={1}
      financials={{
        totalAmount: 3000,
        amountPaid: 1000,
        remainingBalance: 2000,
        status: "PARTIAL",
      }}
      paymentHistory={[]}
      passengers={[
        {
          name: "Ana Torres",
          type: "Titular",
          isTitular: true,
          status: "ACTIVE",
          boardingPointDetails: { location: "Plaza Central", time: "06:00" },
        },
      ]}
      agency={{
        name: "Bruji Tours",
        phone: "+522288492011",
        bankAccounts: [BBVA],
      }}
      {...overrides}
    />,
  );

describe("PartialPaymentView: insignia del grupo según el estado de la reserva", () => {
  it("CONFIRMED: 'Confirmados'", () => {
    renderView();
    expect(screen.getByText("Confirmados")).toBeInTheDocument();
    expect(screen.queryByText("Por confirmar")).not.toBeInTheDocument();
  });

  it("PENDING (anticipo sin cubrir): 'Por confirmar', nunca 'Confirmados'", () => {
    renderView({ bookingStatus: "PENDING" });
    expect(screen.getByText("Por confirmar")).toBeInTheDocument();
    expect(screen.queryByText("Confirmados")).not.toBeInTheDocument();
  });
});

describe("PartialPaymentView: porcentaje cubierto", () => {
  it("total $0 sin saldo: 100 % pagado y 100 % liquidado (no '0 % liquidado')", () => {
    renderView({
      financials: { totalAmount: 0, amountPaid: 0, remainingBalance: 0, status: "PAID" },
    });
    expect(screen.getByText("Viaje 100% pagado")).toBeInTheDocument();
    expect(screen.getByText("100% liquidado")).toBeInTheDocument();
  });

  it("con saldo nunca redondea a 100 %", () => {
    renderView({
      financials: { totalAmount: 1000, amountPaid: 996, remainingBalance: 4, status: "PARTIAL" },
    });
    expect(screen.getByText("99% liquidado")).toBeInTheDocument();
    expect(screen.queryByText("100% liquidado")).not.toBeInTheDocument();
  });
});

describe("PartialPaymentView: abonos en orden cronológico (como el PDF)", () => {
  it("numera 'Abono N' por fecha aunque la API los envíe en otro orden", () => {
    renderView({
      paymentHistory: [
        { id: "p2", date: "2026-11-12T19:10:00Z", amount: 300, method: "CASH", reference: null },
        {
          id: "p1",
          date: "2026-11-01T19:10:00Z",
          amount: 700,
          method: "TRANSFER",
          reference: null,
        },
      ],
    });
    const first = screen.getByText(/Abono 1 •/).closest("div.flex.items-center.justify-between");
    const second = screen.getByText(/Abono 2 •/).closest("div.flex.items-center.justify-between");
    expect(within(first as HTMLElement).getByText(/\+\$700\.00/)).toBeInTheDocument();
    expect(within(second as HTMLElement).getByText(/\+\$300\.00/)).toBeInTheDocument();
  });
});

describe("PartialPaymentView: enviar comprobante por WhatsApp", () => {
  it("con teléfono de la agencia muestra el botón", () => {
    renderView();
    expect(
      screen.getByRole("button", { name: /Enviar comprobante por WhatsApp/ }),
    ).toBeInTheDocument();
  });

  it("sin teléfono de la agencia no ofrece un enlace wa.me vacío", () => {
    renderView({
      agency: {
        name: "Bruji Tours",
        phone: "",
        bankAccounts: [BBVA],
      },
    });
    expect(
      screen.queryByRole("button", { name: /Enviar comprobante por WhatsApp/ }),
    ).not.toBeInTheDocument();
  });
});

describe("PartialPaymentView: dónde hacer tus próximos pagos", () => {
  const nextPayments = () => screen.queryByText("Dónde hacer tus próximos pagos");

  it("una cuenta: banco, titular y CLABE con su botón de copiar", () => {
    renderView();
    expect(nextPayments()).toBeInTheDocument();
    expect(screen.getByText("012 180 00123456789 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar CLABE Interbancaria" })).toBeInTheDocument();
  });

  it("dos cuentas: ambas en orden, sin número de tarjeta (OBS-030)", () => {
    renderView({
      agency: {
        name: "Bruji Tours",
        phone: "+522288492011",
        bankAccounts: [
          BBVA,
          {
            bankName: "Nu",
            accountHolder: "Ana Torres",
            clabeNumber: "638180000123456789",
            cardNumber: "5555666677778888",
          },
        ],
      },
    });
    const first = screen.getByRole("listitem", { name: "Cuenta 1: BBVA" });
    const second = screen.getByRole("listitem", { name: "Cuenta 2: Nu" });
    // Tarjeta solo en la cuenta que la tiene (OBS-030 reabierto: en pantalla sí, en el PDF no).
    expect(within(first).queryByText(/Número de tarjeta/i)).not.toBeInTheDocument();
    expect(within(second).getByText("638 180 00012345678 9")).toBeInTheDocument();
    expect(within(second).getByText("5555 6666 7777 8888")).toBeInTheDocument();
  });

  it("sin cuentas no se dibuja la tarjeta de próximos pagos", () => {
    renderView({ agency: { name: "Bruji Tours", phone: "+522288492011", bankAccounts: [] } });
    expect(nextPayments()).not.toBeInTheDocument();
  });
});

describe("PartialPaymentView: estado de cuenta y referencias", () => {
  it("desglose del libro contable, sin nombres del pasajero dado de baja", () => {
    renderView({
      financials: {
        totalAmount: 2250,
        amountPaid: 1000,
        remainingBalance: 1250,
        status: "PARTIAL",
      },
      statement: {
        concepts: {
          seats: 1,
          unitPrice: 2000,
          baseActive: 2000,
          charges: [
            { type: "CANCELLATION_RETENTION", amount: 250, createdAt: "2026-11-20T10:00:00Z" },
          ],
          totalObligation: 2250,
        },
        cash: { paymentsTotal: 1500, refundsTotal: 500, netPaid: 1000 },
        balance: 1250,
      },
    });
    const breakdown = screen.getByRole("region", { name: "Desglose del estado de cuenta" });
    expect(breakdown).toHaveTextContent("+ Retención por cancelación$250.00 MXN");
    expect(breakdown).toHaveTextContent("Pagado neto$1,000.00 MXN");
    expect(breakdown).toHaveTextContent("Saldo por pagar$1,250.00 MXN");
  });

  it("saldo a favor: se rotula como tal", () => {
    renderView({
      statement: {
        concepts: { seats: 1, unitPrice: 100, baseActive: 100, charges: [], totalObligation: 100 },
        cash: { paymentsTotal: 170, refundsTotal: 0, netPaid: 170 },
        balance: -70,
      },
    });
    expect(screen.getByRole("region", { name: "Desglose del estado de cuenta" })).toHaveTextContent(
      "Saldo a favor$70.00 MXN",
    );
  });

  it("muestra la referencia capturada de cada abono, también en efectivo", () => {
    renderView({
      paymentHistory: [
        {
          id: "p1",
          date: "2026-11-01T10:00:00Z",
          amount: 500,
          method: "CASH",
          reference: "Recibo 7",
        },
        { id: "p2", date: "2026-11-02T10:00:00Z", amount: 500, method: "TRANSFER", reference: "" },
      ],
    });
    expect(screen.getByText("Ref.: Recibo 7")).toBeInTheDocument();
    expect(screen.getAllByText(/^Ref\.:/)).toHaveLength(1);
  });
});
