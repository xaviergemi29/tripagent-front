import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PASSENGER_ROLE } from "@/shared/constants/domain.constants";
import type {
  PaymentRecordOutput,
  TitularRowOutput,
} from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { TravelerGroup } from "../../passengers/TravelerGroup";
import { BookingCard } from "../../mobile/BookingCard";
import { PaymentModalProvider } from "../PaymentModalProvider";
import { RegisterPaymentModal } from "../RegisterPaymentModal";
import {
  coversDeposit,
  findRecentDuplicatePayment,
  getDepositShortcutAmount,
} from "@/features/tour-dashboard/utils/payment-modal.util";

// «Registrar abono» en 1 clic (escritorio y celular) con una sola instancia del modal, y las
// mejoras del modal: resumen, atajos, vista previa y aviso de posible abono duplicado (PQ-C4).

const createPayment = vi.fn();
vi.mock("@/features/tour-dashboard/hooks/usePayments", () => ({
  useCreatePayment: () => ({ mutate: createPayment, isPending: false }),
}));
vi.mock("@/shared/utils/clipboard", () => ({ copyToClipboard: vi.fn(async () => true) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

beforeEach(() => createPayment.mockClear());

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const payment = (overrides: Partial<PaymentRecordOutput> = {}): PaymentRecordOutput =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    amount: 500,
    method: "TRANSFER",
    type: "PAYMENT",
    createdAt: hoursAgo(2),
    referenceInfo: "",
    amountUSD: null,
    amountMXN: null,
    ...overrides,
  }) as PaymentRecordOutput;

// 2 lugares de $1,500 (total $3,000), anticipo $1,000 y $500 abonados: faltan $500 de anticipo.
const titular = (overrides: Partial<TitularRowOutput> = {}): TitularRowOutput =>
  ({
    id: "22222222-2222-4222-8222-222222222222",
    bookingId: "33333333-3333-4333-8333-333333333333",
    role: PASSENGER_ROLE.TITULAR,
    fullName: "Ana Torres",
    whatsapp: "+522281234567",
    groupSize: 1,
    unitPrice: 3000,
    bookingStatus: "PENDING",
    requiredDeposit: 1000,
    hasSeatRight: false,
    bookedAt: new Date().toISOString(),
    formStatus: "COMPLETED",
    seatLabel: null,
    boardingPoint: null,
    boardingPointDetails: null,
    magicToken: "tok123",
    paymentStatus: "PARTIAL",
    paidAmount: 500,
    balance: 2500,
    companions: [],
    payments: [payment()],
    ...overrides,
  }) as TitularRowOutput;

const noop = () => {};

const renderRow = (data = titular(), isAuditMode = false) =>
  render(
    <PaymentModalProvider tourId="t1" tourCurrency="MXN">
      <table>
        <tbody>
          <TravelerGroup
            titular={data}
            tourCurrency="MXN"
            isAuditMode={isAuditMode}
            onRowClick={noop}
            onAssignSeatClick={noop}
            onAddPassengerClick={noop}
            onRemovePassengerClick={noop}
            onRemoveGhostSlotClick={noop}
          />
        </tbody>
      </table>
    </PaymentModalProvider>,
  );

const renderCard = (data = titular(), isAuditMode = false) =>
  render(
    <PaymentModalProvider tourId="t1" tourCurrency="MXN">
      <BookingCard
        titular={data}
        tourCurrency="MXN"
        isAuditMode={isAuditMode}
        onAssignSeatClick={noop}
      />
    </PaymentModalProvider>,
  );

const REGISTER = { name: "Registrar abono" } as const;

describe("«Registrar abono» en 1 clic", () => {
  it.each([
    ["escritorio", renderRow],
    ["celular", renderCard],
  ] as const)("%s: abre el modal con el titular y el resumen de la reserva", async (_, ui) => {
    const user = userEvent.setup();
    ui();
    await user.click(screen.getByRole("button", REGISTER));

    expect(await screen.findByRole("heading", { name: "Registrar abono" })).toBeInTheDocument();
    expect(screen.getByText("Titular: Ana Torres")).toBeInTheDocument();
    const summary = screen.getByLabelText("Resumen de la reserva");
    expect(summary).toHaveTextContent("Total$3,000.00 MXN");
    expect(summary).toHaveTextContent("Pagado$500.00 MXN");
    expect(summary).toHaveTextContent("Saldo pendiente$2,500.00 MXN");
  });

  it.each([
    ["escritorio", renderRow],
    ["celular", renderCard],
  ] as const)("%s: no se ofrece liquidada, cancelada ni en solo consulta", (_, ui) => {
    const { unmount } = ui(titular({ balance: 0, paymentStatus: "PAID", paidAmount: 3000 }));
    expect(screen.queryByRole("button", REGISTER)).not.toBeInTheDocument();
    // El estado de cuenta sigue disponible.
    expect(screen.getByRole("button", { name: "Ver estado de cuenta" })).toBeInTheDocument();
    unmount();

    const cancelled = ui(titular({ bookingStatus: "CANCELLED" }));
    expect(screen.queryByRole("button", REGISTER)).not.toBeInTheDocument();
    cancelled.unmount();

    ui(titular(), true); // Modo Auditoría o Solo Lectura
    expect(screen.queryByRole("button", REGISTER)).not.toBeInTheDocument();
  });

  it("sin el proveedor del Centro de Control no se ofrece (no podría abrir el modal)", () => {
    render(<BookingCard titular={titular()} tourCurrency="MXN" onAssignSeatClick={noop} />);
    expect(screen.queryByRole("button", REGISTER)).not.toBeInTheDocument();
  });
});

describe("RegisterPaymentModal: atajos y vista previa (MXN)", () => {
  const openModal = (props: Partial<Parameters<typeof RegisterPaymentModal>[0]> = {}) =>
    render(
      <RegisterPaymentModal
        isOpen
        onClose={vi.fn()}
        bookingId="b1"
        tourId="t1"
        tourCurrency="MXN"
        balance={2500}
        holderName="Ana Torres"
        deposit={{ hasSeatRight: false, requiredDeposit: 1000, paidAmount: 500 }}
        {...props}
      />,
    );

  it("empieza vacío y con foco en el monto", async () => {
    openModal();
    const amount = await screen.findByLabelText(/Monto a abonar/);
    expect(amount).toHaveValue(null);
    expect(amount).toHaveFocus();
    expect(screen.queryByTestId("payment-preview")).not.toBeInTheDocument();
  });

  it("«Anticipo» llena lo que falta y avisa que se cubre el anticipo", async () => {
    const user = userEvent.setup();
    openModal();
    await user.click(screen.getByRole("button", { name: "Anticipo ($500.00 MXN)" }));

    expect(screen.getByLabelText(/Monto a abonar/)).toHaveValue(500);
    // Ambos atajos visibles: lado a lado desde `sm`.
    expect(screen.getByLabelText("Montos rápidos")).toHaveClass("sm:grid-cols-2");
    const preview = screen.getByTestId("payment-preview");
    expect(preview).toHaveTextContent("Saldo después del abono: $2,000.00 MXN");
    expect(preview).toHaveTextContent(
      "Con este abono se cubre el anticipo requerido para asignar asientos.",
    );
    await user.click(screen.getByRole("button", { name: /Guardar abono/ }));
    expect(createPayment.mock.calls[0]![0].payload).toMatchObject({ amount: 500 });
  });

  it("«Liquidar» llena el saldo exacto y avisa que queda liquidada", async () => {
    const user = userEvent.setup();
    openModal();
    await user.click(screen.getByRole("button", { name: "Liquidar ($2,500.00 MXN)" }));

    expect(screen.getByLabelText(/Monto a abonar/)).toHaveValue(2500);
    expect(screen.getByTestId("payment-preview")).toHaveTextContent(
      "La reserva quedará liquidada al 100 %.",
    );
  });

  it("con el anticipo ya cubierto no se ofrece «Anticipo»", () => {
    openModal({ deposit: { hasSeatRight: true, requiredDeposit: 1000, paidAmount: 1200 } });
    expect(screen.queryByRole("button", { name: /^Anticipo/ })).not.toBeInTheDocument();
    // Solo «Liquidar»: una sola columna.
    const liquidar = screen.getByRole("button", { name: /^Liquidar/ });
    expect(liquidar.parentElement).not.toHaveClass("sm:grid-cols-2");
  });

  it("una corrección conserva su monto y no muestra atajos", async () => {
    openModal({ correctionData: { amount: 800, method: "CASH" } });
    expect(await screen.findByLabelText(/Monto a abonar/)).toHaveValue(800);
    expect(screen.queryByRole("button", { name: /^Liquidar/ })).not.toBeInTheDocument();
  });

  it("la vista previa no aparece si el monto supera el tope", () => {
    openModal();
    fireEvent.change(screen.getByLabelText(/Monto a abonar/), { target: { value: "9000" } });
    expect(screen.queryByTestId("payment-preview")).not.toBeInTheDocument();
  });

  it("devolución: «Saldo restante por devolver»", async () => {
    openModal({ mode: "REFUND", balance: 400 });
    fireEvent.change(await screen.findByLabelText(/Monto devuelto/), {
      target: { value: "100" },
    });
    expect(screen.getByTestId("payment-preview")).toHaveTextContent(
      "Saldo restante por devolver: $300.00 MXN",
    );
  });

  it("aviso de posible duplicado en 24 h: informa sin bloquear el guardado", async () => {
    const user = userEvent.setup();
    openModal({ recentPayments: [payment({ amount: 500, createdAt: hoursAgo(3) })] });
    fireEvent.change(screen.getByLabelText(/Monto a abonar/), { target: { value: "500" } });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Ya existe un abono por $500.00 MXN registrado hace 3 h. Confirma que no sea un comprobante repetido.",
    );
    const save = screen.getByRole("button", { name: /Guardar abono/ });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    expect(createPayment).toHaveBeenCalledTimes(1);
  });

  it("selector de método accesible: radios reales con ícono y 44 px", () => {
    openModal();
    const cash = screen.getByRole("radio", { name: /Efectivo/ });
    expect(cash).toHaveClass("sr-only");
    expect(cash.closest("label")).toHaveClass("min-h-[44px]");
    expect(screen.getByRole("radio", { name: /SPEI \/ Transf\./ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Tarjeta/ })).toBeInTheDocument();
  });
});

describe("payment-modal.util", () => {
  const deposit = { hasSeatRight: false, requiredDeposit: 1000, paidAmount: 500 };

  it("«Cubrir anticipo» solo si lo que falta es menor al saldo", () => {
    expect(getDepositShortcutAmount(deposit, 2500)).toBe(500);
    expect(getDepositShortcutAmount(deposit, 500)).toBeNull();
    expect(getDepositShortcutAmount({ ...deposit, hasSeatRight: true }, 2500)).toBeNull();
    expect(coversDeposit(deposit, 499.99)).toBe(false);
    expect(coversDeposit(deposit, 500)).toBe(true);
  });

  it("duplicado: mismo monto, vigente y dentro de 24 h", () => {
    const now = new Date();
    const recent = payment({ createdAt: hoursAgo(5) });
    expect(findRecentDuplicatePayment([recent], 500, now)).toBe(recent);
    expect(findRecentDuplicatePayment([recent], 400, now)).toBeNull();
    expect(findRecentDuplicatePayment([payment({ createdAt: hoursAgo(30) })], 500, now)).toBeNull();
    const voided = [
      recent,
      payment({
        id: "44444444-4444-4444-8444-444444444444",
        type: "VOID",
        amount: -500,
        voidedPaymentId: recent.id,
      }),
    ];
    expect(findRecentDuplicatePayment(voided, 500, now)).toBeNull();
  });
});
