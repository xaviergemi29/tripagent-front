import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TravelerDetailDrawer } from "../TravelerDetailDrawer";
import { PaymentModalProvider } from "../PaymentModalProvider";
import { RegisterPaymentModal } from "../RegisterPaymentModal";
import {
  getPaymentBlockReason,
  PAYMENT_BLOCK_MESSAGE,
} from "@/features/tour-dashboard/utils/payment-access.util";

// P1.1: «+ Registrar abono» solo se ofrece cuando la API lo aceptaría (tour abierto, cuenta con
// escritura y reserva vigente). Si no, el Drawer explica por qué y el modal no guarda.

const createPayment = vi.fn();
vi.mock("@/features/tour-dashboard/hooks/useBookingActions", () => ({
  useCancelFullBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useVoidCharge: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/features/tour-dashboard/hooks/usePayments", () => ({
  useCreatePayment: () => ({ mutate: createPayment, isPending: false }),
  useVoidPayment: () => ({ mutate: vi.fn(), isPending: false }),
}));

// 2 lugares de $1,000 con $500 abonados: $1,500 por cobrar.
const titular = (overrides: Record<string, unknown> = {}) =>
  ({
    id: "trav-1",
    bookingId: "book-1",
    role: "TITULAR",
    fullName: "Ana Torres",
    whatsapp: "+522281234567",
    bookingStatus: "PENDING",
    paidAmount: 500,
    balance: 1500,
    retainedPenaltyTotal: 0,
    refundableSurplus: 0,
    unitPrice: 1000,
    groupSize: 2,
    companions: [],
    payments: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        amount: 500,
        method: "TRANSFER",
        type: "PAYMENT",
        createdAt: "2026-11-20T10:00:00.000Z",
        referenceInfo: "SPEI 0042",
        amountUSD: null,
        amountMXN: null,
      },
    ],
    ledger: {
      seats: 2,
      unitPrice: 1000,
      baseActive: 2000,
      charges: [],
      chargesTotal: 0,
      totalObligation: 2000,
      netPaid: 500,
      balance: 1500,
      refundableSurplus: 0,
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

const REGISTER_PAYMENT = { name: "+ Registrar abono" } as const;

describe("getPaymentBlockReason", () => {
  it("prioriza Solo Lectura, luego tour cerrado y al final la reserva cancelada", () => {
    const base = { canWrite: true, isTourClosed: false, isBookingCancelled: false };
    expect(getPaymentBlockReason(base)).toBeNull();
    expect(getPaymentBlockReason({ ...base, canWrite: false, isTourClosed: true })).toBe(
      "READ_ONLY",
    );
    expect(getPaymentBlockReason({ ...base, isTourClosed: true, isBookingCancelled: true })).toBe(
      "TOUR_CLOSED",
    );
    expect(getPaymentBlockReason({ ...base, isBookingCancelled: true })).toBe("BOOKING_CANCELLED");
  });
});

describe("Drawer financiero: «+ Registrar abono»", () => {
  it("tour operable, cuenta activa y saldo pendiente: se ofrece y abre el modal", async () => {
    const user = userEvent.setup();
    renderDrawer();
    expect(screen.getByRole("button", { name: "Cancelar reserva completa" })).toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", REGISTER_PAYMENT));
    expect(await screen.findByText("Registrar abono")).toBeInTheDocument();
  });

  it("sin saldo pendiente no se ofrece", () => {
    renderDrawer({ traveler: titular({ balance: 0 }) });
    expect(screen.queryByRole("button", REGISTER_PAYMENT)).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("Modo Auditoría (tour cerrado): solo consulta, con aviso y sin «Peligro»", () => {
    renderDrawer({ isAuditMode: true, isTourClosed: true, canVoidPayments: false });
    expect(screen.queryByRole("button", REGISTER_PAYMENT)).not.toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(PAYMENT_BLOCK_MESSAGE.TOUR_CLOSED);
    expect(
      screen.queryByRole("button", { name: "Cancelar reserva completa" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Anular abono" })).not.toBeInTheDocument();
  });

  it("Modo Solo Lectura: aviso de la cuenta, sin abonos ni cancelación", () => {
    renderDrawer({ isAuditMode: true, canWrite: false, canVoidPayments: false });
    expect(screen.queryByRole("button", REGISTER_PAYMENT)).not.toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(PAYMENT_BLOCK_MESSAGE.READ_ONLY);
    expect(
      screen.queryByRole("button", { name: "Cancelar reserva completa" }),
    ).not.toBeInTheDocument();
  });

  it("reserva cancelada con saldo: sin abonos, sin «Peligro» y sin aviso de tour cerrado", () => {
    renderDrawer({
      traveler: titular({ bookingStatus: "CANCELLED" }),
      isAuditMode: true,
      canVoidPayments: true,
    });
    expect(screen.queryByRole("button", REGISTER_PAYMENT)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancelar reserva completa" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    // La corrección de un abono mal capturado sigue disponible (corte de caja).
    expect(screen.getByRole("button", { name: "Anular abono" })).toBeInTheDocument();
  });

  it("reserva cancelada con saldo a favor: conserva solo «Registrar devolución»", () => {
    renderDrawer({
      traveler: titular({
        bookingStatus: "CANCELLED",
        balance: 0,
        refundableSurplus: 200,
        ledger: {
          seats: 0,
          unitPrice: 1000,
          baseActive: 0,
          charges: [],
          chargesTotal: 300,
          totalObligation: 300,
          netPaid: 500,
          balance: -200,
          refundableSurplus: 200,
        },
      }),
      isAuditMode: true,
      canVoidPayments: true,
    });
    expect(screen.getByRole("button", { name: /Registrar devolución/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", REGISTER_PAYMENT)).not.toBeInTheDocument();
  });

  it("sin escritura no se ofrece la devolución aunque haya saldo a favor", () => {
    renderDrawer({
      traveler: titular({ balance: 0, refundableSurplus: 200 }),
      canWrite: false,
      canVoidPayments: true,
    });
    expect(screen.queryByRole("button", { name: /Registrar devolución/ })).not.toBeInTheDocument();
  });
});

describe("RegisterPaymentModal: guardia defensiva", () => {
  const renderModal = (props: Partial<Parameters<typeof RegisterPaymentModal>[0]> = {}) =>
    render(
      <RegisterPaymentModal
        isOpen
        onClose={vi.fn()}
        bookingId="book-1"
        tourId="t1"
        tourCurrency="MXN"
        balance={1500}
        {...props}
      />,
    );

  it.each([
    [{ isTourClosed: true }, PAYMENT_BLOCK_MESSAGE.TOUR_CLOSED],
    [{ canWrite: false }, PAYMENT_BLOCK_MESSAGE.READ_ONLY],
    [{ isBookingCancelled: true }, PAYMENT_BLOCK_MESSAGE.BOOKING_CANCELLED],
  ])("abono bloqueado (%o): explica el motivo y no guarda", (props, message) => {
    renderModal(props);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("button", { name: /Guardar abono/ })).toBeDisabled();
  });

  it("un reembolso no pasa por la guardia de abonos", async () => {
    renderModal({ mode: "REFUND", isBookingCancelled: true, balance: 200 });
    expect(screen.queryByText(PAYMENT_BLOCK_MESSAGE.BOOKING_CANCELLED)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Guardar devolución/ })).toBeEnabled(),
    );
  });
});
