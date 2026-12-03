import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TravelerDetailDrawer } from "../TravelerDetailDrawer";
import { PaymentModalProvider } from "../PaymentModalProvider";

// Drawer financiero del titular: libro contable (métricas y línea de tiempo), anular cargos,
// devolución del saldo a favor y cancelación total con el modal de resolución. Los topes y la
// ecuación los aplica la API (`test/financial-flows.test.ts`); aquí se revisa lo que se muestra y
// lo que se envía. El modal de resolución tiene sus propias pruebas.

const cancelFullBooking = vi.fn();
const voidCharge = vi.fn();
vi.mock("@/features/tour-dashboard/hooks/useBookingActions", () => ({
  useCancelFullBooking: () => ({ mutate: cancelFullBooking, isPending: false }),
  useVoidCharge: () => ({ mutate: voidCharge, isPending: false }),
}));
vi.mock("@/features/tour-dashboard/hooks/usePayments", () => ({
  useCreatePayment: () => ({ mutate: vi.fn(), isPending: false }),
  useVoidPayment: () => ({ mutate: vi.fn(), isPending: false }),
}));

// 2 lugares de $100 con una baja retenida en $50: total $150, pagado neto $200 → $50 a favor.
const titular = (overrides: Record<string, unknown> = {}) =>
  ({
    id: "trav-1",
    bookingId: "book-1",
    role: "TITULAR",
    fullName: "Ana Torres",
    whatsapp: "+522281234567",
    bookingStatus: "CONFIRMED",
    paidAmount: 200,
    balance: 0,
    retainedPenaltyTotal: 50,
    refundableSurplus: 50,
    unitPrice: 100,
    groupSize: 1,
    companions: [],
    payments: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        amount: 250,
        method: "TRANSFER",
        type: "PAYMENT",
        createdAt: "2026-11-20T10:00:00.000Z",
        referenceInfo: "SPEI 0042",
        registeredBy: "Laura",
        amountUSD: null,
        amountMXN: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        amount: -250,
        method: "TRANSFER",
        type: "VOID",
        voidedPaymentId: "11111111-1111-4111-8111-111111111111",
        createdAt: "2026-11-20T11:00:00.000Z",
        referenceInfo: "Anulación: Monto equivocado",
        amountUSD: null,
        amountMXN: null,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        amount: 200,
        method: "CASH",
        type: "PAYMENT",
        createdAt: "2026-11-20T12:00:00.000Z",
        referenceInfo: "Recibo 7",
        amountUSD: null,
        amountMXN: null,
      },
    ],
    ledger: {
      seats: 1,
      unitPrice: 100,
      baseActive: 100,
      charges: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          type: "CANCELLATION_RETENTION",
          amount: 50,
          mxnEquivalent: null,
          reason: "Política de cancelación",
          passengerName: "Leo Torres",
          createdAt: "2026-11-21T09:00:00.000Z",
          createdBy: "Laura",
          voidedAt: null,
        },
      ],
      chargesTotal: 50,
      totalObligation: 150,
      netPaid: 200,
      balance: -50,
      refundableSurplus: 50,
    },
    ...overrides,
  }) as never;

const renderDrawer = (props: Partial<Parameters<typeof TravelerDetailDrawer>[0]> = {}) =>
  render(
    // El Drawer abre la instancia compartida del modal de abono / devolución.
    <PaymentModalProvider tourId="t1" tourCurrency="MXN">
      <TravelerDetailDrawer
        tourId="t1"
        tourCurrency="MXN"
        traveler={titular()}
        isOpen
        onClose={vi.fn()}
        {...props}
      />
    </PaymentModalProvider>,
  );

beforeEach(() => {
  cancelFullBooking.mockClear();
  voidCharge.mockClear();
});

describe("Drawer financiero: libro contable de la reserva", () => {
  it("la cabecera no ofrece 'Editar Datos' (el perfil se edita en el Directorio), ni con Modo Auditoría", () => {
    const { unmount } = renderDrawer();
    expect(screen.queryByTitle("Editar Datos")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
    unmount();
    renderDrawer({ isAuditMode: true });
    expect(screen.queryByTitle("Editar Datos")).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Acción no disponible/)).not.toBeInTheDocument();
  });

  it("muestra 3 métricas: total con lugares + retención, pagado neto y saldo a favor", () => {
    renderDrawer();
    const summary = screen.getByLabelText("Resumen de la reserva");
    expect(within(summary).getByText("$150.00 MXN")).toBeInTheDocument();
    expect(within(summary).getByText("$200.00 MXN")).toBeInTheDocument();
    expect(screen.getByText("$100.00 MXN lugares + $50.00 MXN retención")).toBeInTheDocument();
    expect(screen.getByText("Saldo a favor")).toBeInTheDocument();
  });

  it("línea de tiempo cronológica: abono anulado y su VOID tachados, cargo con pasajero y usuario", () => {
    renderDrawer();
    const items = within(
      screen.getByRole("list", { name: "Movimientos de la reserva" }),
    ).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Abono"),
      expect.stringContaining("Anulación de abono"),
      expect.stringContaining("Abono"),
      expect.stringContaining("Retención por cancelación"),
    ]);
    expect(items[0]).toHaveTextContent("Anulado");
    expect(items[0]).toHaveTextContent("Ref.: SPEI 0042");
    expect(items[0]).toHaveTextContent("Laura");
    expect(items[1]).toHaveTextContent("Anulación: Monto equivocado");
    expect(items[2]).toHaveTextContent("Ref.: Recibo 7");
    expect(items[3]).toHaveTextContent("Pasajero: Leo Torres");
    expect(items[3]).toHaveTextContent("+$50.00 MXN");
    // Solo el abono vigente se puede anular.
    expect(screen.getAllByRole("button", { name: "Anular abono" })).toHaveLength(1);
  });

  it("anula un cargo con motivo obligatorio", async () => {
    const user = userEvent.setup();
    renderDrawer();
    await user.click(screen.getByRole("button", { name: "Anular cargo" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Anular retención", { selector: "h2" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/Reserva de .+ · Perdonar o corregir penalización/);
    expect(dialog).toHaveTextContent(/\(baja de Leo Torres\) se restará del total de la reserva/);
    const reason = within(dialog).getByLabelText(/Motivo de la anulación/);
    expect(within(dialog).getByText("0/300")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Anular retención" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/mínimo 3 caracteres/);
    expect(voidCharge).not.toHaveBeenCalled();

    await user.type(reason, "Capturado por error");
    expect(within(dialog).getByText("19/300")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Anular retención" }));
    expect(voidCharge).toHaveBeenCalledWith(
      {
        bookingId: "book-1",
        chargeId: "44444444-4444-4444-8444-444444444444",
        data: { reason: "Capturado por error" },
      },
      expect.anything(),
    );
  });

  it("con saldo a favor ofrece Registrar Devolución; en Modo Auditoría, no", async () => {
    const user = userEvent.setup();
    const { unmount } = renderDrawer();
    expect(screen.getByRole("note")).toHaveTextContent("A devolver al titular$50.00 MXN");
    await user.click(screen.getByRole("button", { name: /Registrar devolución/ }));
    expect(
      await screen.findByRole("heading", { name: "Registrar devolución" }),
    ).toBeInTheDocument();
    unmount();

    renderDrawer({ isAuditMode: true });
    expect(screen.getByRole("note")).toHaveTextContent("$50.00 MXN");
    expect(screen.queryByRole("button", { name: /Registrar devolución/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Anular cargo" })).not.toBeInTheDocument();
  });
});

describe("Cancelar la reserva completa (modal de resolución)", () => {
  it("retener todo lo disponible cierra la reserva en $0 y envía la resolución", async () => {
    const user = userEvent.setup();
    renderDrawer({
      traveler: titular({
        refundableSurplus: 0,
        retainedPenaltyTotal: 0,
        ledger: {
          seats: 2,
          unitPrice: 100,
          baseActive: 200,
          charges: [],
          chargesTotal: 0,
          totalObligation: 200,
          netPaid: 100,
          balance: 100,
          refundableSurplus: 0,
        },
      }),
    });
    await user.click(screen.getByRole("button", { name: "Cancelar reserva completa" }));
    const dialog = await screen.findByRole("dialog");
    // Al cancelar todo no se ofrece "Dejar saldo en la reserva".
    expect(
      within(dialog).queryByRole("button", { name: /Dejar saldo en la reserva/ }),
    ).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /Retener como penalización/ }));
    expect(within(dialog).getByTestId("resolution-preview-balance")).toHaveTextContent("$0.00");

    await user.click(within(dialog).getByRole("button", { name: "Confirmar cancelación" }));
    expect(cancelFullBooking).toHaveBeenCalledWith(
      {
        bookingId: "book-1",
        tourId: "t1",
        resolution: { resolutionType: "RETAIN_PENALTY", retentionAmount: 100 },
      },
      expect.anything(),
    );
  });

  it("sin dinero disponible: confirmación simple sin montos", async () => {
    const user = userEvent.setup();
    renderDrawer({
      traveler: titular({
        payments: [],
        refundableSurplus: 0,
        retainedPenaltyTotal: 0,
        ledger: {
          seats: 2,
          unitPrice: 100,
          baseActive: 200,
          charges: [],
          chargesTotal: 0,
          totalObligation: 200,
          netPaid: 0,
          balance: 200,
          refundableSurplus: 0,
        },
      }),
    });
    await user.click(screen.getByRole("button", { name: "Cancelar reserva completa" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/no tiene pagos disponibles para retener o devolver/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Retención/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Confirmar cancelación" }));
    expect(cancelFullBooking).toHaveBeenCalledWith(
      { bookingId: "book-1", tourId: "t1", resolution: {} },
      expect.anything(),
    );
  });
});
