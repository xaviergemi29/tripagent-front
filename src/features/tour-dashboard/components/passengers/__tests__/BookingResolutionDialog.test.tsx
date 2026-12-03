import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BookingResolutionDialog } from "../BookingResolutionDialog";
import { RESOLUTION_MODE } from "@/features/tour-dashboard/utils/booking-resolution.util";

// Baja de un pasajero con resolución del dinero (libro contable). Tour de $100 por lugar, 2 lugares.
const group = (netPaid: number) =>
  ({
    id: "trav-1",
    bookingId: "book-1",
    fullName: "Leo Torres",
    groupSize: 2,
    unitPrice: 100,
    paidAmount: netPaid,
    balance: Math.max(0, 200 - netPaid),
    companions: [],
    ledger: {
      seats: 2,
      unitPrice: 100,
      baseActive: 200,
      charges: [],
      chargesTotal: 0,
      totalObligation: 200,
      netPaid,
      balance: 200 - netPaid,
      refundableSurplus: 0,
    },
  }) as never;

const renderDialog = (
  props: Partial<Parameters<typeof BookingResolutionDialog>[0]> & { netPaid?: number } = {},
) => {
  const onConfirm = vi.fn();
  const { netPaid = 100, ...rest } = props;
  render(
    <BookingResolutionDialog
      isOpen
      mode={RESOLUTION_MODE.REMOVE_PASSENGER}
      titular={group(netPaid)}
      passengerName="María Torres"
      seatLabel="7"
      tourCurrency="MXN"
      onConfirm={onConfirm}
      onClose={vi.fn()}
      {...rest}
    />,
  );
  return { onConfirm };
};

const setAmount = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("BookingResolutionDialog: baja con dinero disponible", () => {
  it("preset Retener usa el tope (min(disponible, precio)) y la vista previa refleja la ecuación", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200 });
    expect(screen.getByText(/Tope máximo para esta baja:/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    expect(screen.getByLabelText(/Retención \(MXN\)/)).toHaveValue(100);
    // 1 lugar ($100) + retención $100 = $200; pagado $200 → saldo $0.
    expect(screen.getByTestId("resolution-preview-balance")).toHaveTextContent("$0.00 MXN");

    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({
      resolutionType: "RETAIN_PENALTY",
      retentionAmount: 100,
    });
  });

  it("montos combinables: retención + devolución con datos del reembolso; rechaza superar el tope", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200 });
    await user.click(screen.getByRole("button", { name: /Devolver al cliente/ }));
    setAmount(/Retención \(MXN\)/, "30");
    setAmount(/Devolución \(MXN\)/, "80");
    expect(screen.getByRole("alert")).toHaveTextContent(/no puede superar \$100\.00 MXN/);
    expect(screen.getByRole("button", { name: "Confirmar baja" })).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();

    setAmount(/Devolución \(MXN\)/, "70");
    await user.type(screen.getByLabelText("Referencia (opcional)"), "SPEI 99");
    await user.type(screen.getByLabelText("Nota o motivo interno (opcional)"), "Cambio de planes");
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({
      resolutionType: "REFUND",
      retentionAmount: 30,
      refund: { amount: 70, method: "TRANSFER", referenceInfo: "SPEI 99" },
      reason: "Cambio de planes",
    });
  });

  it("preselecciona Dejar saldo en la reserva, sin error inicial y con la explicación visible", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();
    const transfer = screen.getByRole("button", { name: /Dejar saldo en la reserva/ });
    expect(transfer).toHaveAttribute("aria-pressed", "true");
    expect(transfer).toHaveTextContent("Por defecto");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("resolution-explanation")).toHaveTextContent(
      /los \$100\.00 MXN disponibles se quedan en la reserva y cubren el lugar de Leo Torres/,
    );
    expect(
      screen.getByText(/asiento #7 queda libre en el croquis del vehículo/),
    ).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "Confirmar baja" });
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith({ resolutionType: "TRANSFER_TO_BOOKING" });
  });

  it("Retener con sobrante: explica que el resto se abona al titular y avisa sobre el motivo", async () => {
    const user = userEvent.setup();
    renderDialog({ netPaid: 200 });
    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    setAmount(/Retención \(MXN\)/, "30");
    expect(screen.getByTestId("resolution-explanation")).toHaveTextContent(
      /La agencia retiene \$30\.00 MXN y los \$170\.00 MXN restantes se quedan abonados automáticamente al lugar de Leo Torres/,
    );
    expect(screen.getByText(/El motivo es solo una nota informativa/)).toHaveTextContent(
      /campo Devolución \(MXN\)/,
    );

    setAmount(/Devolución \(MXN\)/, "20");
    expect(screen.getByTestId("resolution-explanation")).toHaveTextContent(
      /retención \$30\.00 MXN, devolución \$20\.00 MXN y \$150\.00 MXN abonados/,
    );
  });

  it("Transferir oculta retención y devolución y envía ambos en 0", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200 });
    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    setAmount(/Retención \(MXN\)/, "30");
    setAmount(/Devolución \(MXN\)/, "70");
    expect(screen.getByLabelText("Referencia (opcional)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Dejar saldo en la reserva/ }));
    expect(screen.queryByLabelText(/Retención \(MXN\)/)).toBeNull();
    expect(screen.queryByLabelText(/Devolución \(MXN\)/)).toBeNull();
    expect(screen.queryByLabelText("Referencia (opcional)")).toBeNull();
    expect(screen.queryByLabelText("Método de devolución")).toBeNull();
    // 1 lugar ($100) sin retención; pagado $200 sin devolución → $100 a favor.
    expect(screen.getByTestId("resolution-preview-balance")).toHaveTextContent("$100.00 MXN");
    expect(screen.queryByText("Incluye retención")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({ resolutionType: "TRANSFER_TO_BOOKING" });
  });

  it("Retener también permite combinar retención y devolución", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200 });
    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    expect(screen.getByLabelText(/Devolución \(MXN\)/)).toBeInTheDocument();
    setAmount(/Retención \(MXN\)/, "30");
    setAmount(/Devolución \(MXN\)/, "70");
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({
      resolutionType: "RETAIN_PENALTY",
      retentionAmount: 30,
      refund: { amount: 70, method: "TRANSFER" },
    });
  });

  it("cancelación total: sin selección inicial, botón deshabilitado hasta elegir y sin Transferir", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200, mode: RESOLUTION_MODE.CANCEL_BOOKING });
    expect(screen.queryByRole("button", { name: /Dejar saldo en la reserva/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Retener como penalización/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const confirm = screen.getByRole("button", { name: "Confirmar cancelación" });
    expect(confirm).toBeDisabled();
    expect(screen.getByText(/Elige si retienes el dinero como penalización/)).toBeInTheDocument();
    expect(screen.getByText(/se liberan sus lugares y asientos/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith({
      resolutionType: "RETAIN_PENALTY",
      retentionAmount: 200,
    });
  });

  it("cancelación total con reparto del 100 %: explica retención y devolución sin abonar al titular", async () => {
    const user = userEvent.setup();
    renderDialog({ netPaid: 200, mode: RESOLUTION_MODE.CANCEL_BOOKING });
    await user.click(screen.getByRole("button", { name: /Retener como penalización/ }));
    const explanation = screen.getByTestId("resolution-explanation");
    expect(explanation).toHaveTextContent(
      "La agencia retiene el total disponible ($200.00 MXN) como penalización por cancelación.",
    );

    setAmount(/Retención \(MXN\)/, "120");
    setAmount(/Devolución \(MXN\)/, "80");
    expect(explanation).toHaveTextContent(
      "Se repartió el 100 % del dinero disponible ($200.00 MXN): la agencia retiene $120.00 MXN y se devuelven $80.00 MXN al cliente.",
    );
    expect(explanation).not.toHaveTextContent(/abonar|abonados|Leo Torres/);
    expect(screen.getByRole("button", { name: "Confirmar cancelación" })).toBeEnabled();
  });

  it("baja con reparto completo: aclara que no queda sobrante para el titular", async () => {
    const user = userEvent.setup();
    renderDialog({ netPaid: 100 });
    await user.click(screen.getByRole("button", { name: /Devolver al cliente/ }));
    expect(screen.getByTestId("resolution-explanation")).toHaveTextContent(
      "Se devolverá el total disponible ($100.00 MXN) al cliente (indica el método de entrega); no queda saldo sobrante para abonar al lugar de Leo Torres.",
    );
  });

  it("tour en USD: pide el equivalente en pesos de la retención y pesos + TC de la devolución", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 200, tourCurrency: "USD" });
    await user.click(screen.getByRole("button", { name: /Devolver al cliente/ }));
    setAmount(/Retención \(USD\)/, "50");
    setAmount(/Devolución \(USD\)/, "50");
    expect(screen.getByRole("alert")).toHaveTextContent(/equivalente en pesos/);
    expect(screen.getByRole("button", { name: "Confirmar baja" })).toBeDisabled();

    setAmount(/Equivalente en pesos de la retención/, "1000");
    expect(screen.getByRole("alert")).toHaveTextContent(/pesos devueltos/);

    setAmount(/Pesos devueltos/, "975");
    setAmount(/Tipo de cambio/, "19.5");
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({
      resolutionType: "REFUND",
      retentionAmount: 50,
      retentionMxnEquivalent: 1000,
      refund: { amount: 50, method: "TRANSFER", collectedAmount: 975, exchangeRate: 19.5 },
    });
  });

  it("sin dinero disponible: confirmación simple sin montos", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ netPaid: 0 });
    expect(
      screen.getByText(/no tiene pagos disponibles para retener o devolver/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Retener como penalización/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({});
  });
});

describe("BookingResolutionDialog: baja del titular", () => {
  it("primero elige al nuevo titular (usePromoteTitular) y luego resuelve la baja", async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn().mockResolvedValue({});
    const { onConfirm } = renderDialog({
      passengerName: "Leo Torres",
      promoteCandidates: [{ id: "trav-2", fullName: "María Torres" }],
      onPromote,
    });
    expect(screen.getByText("Elige al nuevo titular")).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Asignar titular y continuar" });
    expect(next).toBeDisabled();

    await user.click(screen.getByLabelText("María Torres"));
    await user.click(next);
    expect(onPromote).toHaveBeenCalledWith("trav-2");

    expect(await screen.findByText("¿Dar de baja a Leo Torres?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Dejar saldo en la reserva/ }));
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }));
    expect(onConfirm).toHaveBeenCalledWith({ resolutionType: "TRANSFER_TO_BOOKING" });
  });

  it("si la promoción falla (p. ej. menor de edad) se queda en el paso de elección", async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn().mockRejectedValue({ status: 400 });
    renderDialog({
      passengerName: "Leo Torres",
      promoteCandidates: [{ id: "trav-3", fullName: "Niño Torres" }],
      onPromote,
    });
    await user.click(screen.getByLabelText("Niño Torres"));
    await user.click(screen.getByRole("button", { name: "Asignar titular y continuar" }));
    expect(onPromote).toHaveBeenCalled();
    expect(screen.getByText("Elige al nuevo titular")).toBeInTheDocument();
  });

  it("acompañante menor: deshabilitado con la etiqueta", () => {
    renderDialog({
      passengerName: "Leo Torres",
      promoteCandidates: [
        { id: "trav-2", fullName: "María Torres", isMinor: false },
        { id: "trav-3", fullName: "Niño Torres", isMinor: true },
      ],
      onPromote: vi.fn(),
    });
    expect(screen.getByRole("radio", { name: /Niño Torres/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /María Torres/ })).toBeEnabled();
    expect(screen.getByText("(Menor de edad — no puede ser titular)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Asignar titular y continuar" })).toBeInTheDocument();
  });

  it("todos menores: avisa y ofrece la cancelación total", async () => {
    const user = userEvent.setup();
    const onCancelBookingInstead = vi.fn();
    renderDialog({
      passengerName: "Leo Torres",
      promoteCandidates: [{ id: "trav-3", fullName: "Niño Torres", isMinor: true }],
      onPromote: vi.fn(),
      onCancelBookingInstead,
    });
    expect(screen.getByText(/no hay a quién nombrar titular/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Asignar titular y continuar" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancelar la reserva completa" }));
    expect(onCancelBookingInstead).toHaveBeenCalled();
  });
});
