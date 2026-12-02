import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BookingSuccessView } from "../BookingSuccessView";

const copy = vi.fn<(text: string) => Promise<boolean>>(async () => true);
vi.mock("@/shared/utils/clipboard", () => ({ copyToClipboard: (t: string) => copy(t) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const BBVA = {
  bankName: "BBVA",
  accountHolder: "Viajes Xalapa SA",
  clabeNumber: "012345678901234567",
  cardNumber: "4152313412345678",
};
const SANTANDER = {
  bankName: "Santander",
  accountHolder: "Ana Torres",
  clabeNumber: "014180655012345678",
  cardNumber: null,
};

/** Payload de PENDING_PAYMENT (`GET /magic-tokens/:token/validate`). */
const booking = (over: Record<string, unknown> = {}) => ({
  bookingId: "booking-1",
  agencyName: "Viajes Xalapa",
  agencyPhone: "+522281234567",
  titularName: "Ana Torres",
  passengers: [{ name: "Ana Torres", isTitular: true, boardingPoint: "Plaza (06:00)" }],
  totalAmount: 3000,
  depositAmount: 500,
  acceptsBankTransfer: true,
  bankAccounts: [BBVA],
  acceptsCreditCard: false,
  acceptsCash: false,
  cashInstructions: null,
  ...over,
});

const renderView = (over?: Record<string, unknown>) =>
  render(
    <BookingSuccessView
      booking={booking(over)}
      tourInfo={{ title: "Cuetzalan", departureDateTime: "2026-12-20", currency: "MXN" }}
      titularName="Ana Torres"
    />,
  );

describe("BookingSuccessView: métodos y opciones de pago", () => {
  it("CLABE y tarjeta formateadas en una línea, cada una con su botón de copiar (sin espacios)", async () => {
    renderView();

    const clabe = screen.getByText("012 345 67890123456 7");
    const card = screen.getByText("4152 3134 1234 5678");
    expect(clabe.className).toMatch(/whitespace-nowrap/);
    expect(card.className).toMatch(/whitespace-nowrap/);
    expect(screen.getByText(/Número de tarjeta/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Copiar CLABE Interbancaria" }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith("012345678901234567"));

    await userEvent.click(screen.getByRole("button", { name: "Copiar número de tarjeta" }));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith("4152313412345678"));
    // Jerarquía: CLABE primaria (índigo) y tarjeta secundaria (borde, fondo blanco).
    expect(screen.getByRole("button", { name: "Copiar CLABE Interbancaria" }).className).toMatch(
      /bg-indigo-600/,
    );
    expect(screen.getByRole("button", { name: "Copiar número de tarjeta" }).className).toMatch(
      /border-slate-300 bg-white/,
    );
    // Cada botón tiene su propio estado: solo el de la tarjeta dice "¡Copiada!".
    expect(screen.getByRole("button", { name: "Copiar número de tarjeta" })).toHaveTextContent(
      "¡Copiada!",
    );
    expect(screen.getByRole("button", { name: "Copiar CLABE Interbancaria" })).toHaveTextContent(
      "Copiar CLABE",
    );
  });

  it("una cuenta sin tarjeta no muestra la fila de tarjeta", () => {
    renderView({ bankAccounts: [{ ...BBVA, cardNumber: null }] });
    expect(screen.getByText("CLABE Interbancaria")).toBeInTheDocument();
    expect(screen.queryByText(/Número de tarjeta/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/cualquiera de estas cuentas/)).not.toBeInTheDocument();
  });

  it("dos cuentas: cada una en su bloque, en orden, con su propio botón de copiar", async () => {
    renderView({ bankAccounts: [BBVA, SANTANDER] });

    expect(
      screen.getByText("Puedes transferir a cualquiera de estas cuentas."),
    ).toBeInTheDocument();
    const first = screen.getByRole("listitem", { name: "Cuenta 1: BBVA" });
    const second = screen.getByRole("listitem", { name: "Cuenta 2: Santander" });
    expect(within(first).getByText("012 345 67890123456 7")).toBeInTheDocument();
    expect(within(second).getByText("014 180 65501234567 8")).toBeInTheDocument();
    expect(within(second).queryByText(/Número de tarjeta/i)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Copiar CLABE Interbancaria de la cuenta 2" }),
    );
    await waitFor(() => expect(copy).toHaveBeenCalledWith("014180655012345678"));
  });

  it("cuenta migrada sin banco ni titular: textos de respaldo, sin huecos", () => {
    renderView({ bankAccounts: [{ ...SANTANDER, bankName: "", accountHolder: "" }] });
    expect(screen.getByText("Banco sin capturar")).toBeInTheDocument();
    expect(screen.getByText("Titular sin capturar")).toBeInTheDocument();
  });

  it("con cuentas no muestra el botón de pedir datos", () => {
    renderView();
    expect(
      screen.queryByRole("link", {
        name: "Contactar a la agencia por WhatsApp para pedir datos de transferencia",
      }),
    ).not.toBeInTheDocument();
  });

  it("tarjeta: sin enlace de pago, ofrece contactar a la agencia por WhatsApp (2026-11-22)", () => {
    // Solo tarjeta: el bloque de pagos no queda vacío.
    renderView({ acceptsBankTransfer: false, acceptsCreditCard: true });

    expect(screen.getByText("Pago con tarjeta")).toBeInTheDocument();
    const link = screen.getByRole("link", {
      name: "Contactar a la agencia por WhatsApp para pagar con tarjeta",
    });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/522281234567\?text=/);
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain(
      'quiero pagar con tarjeta mi reservación para "Cuetzalan"',
    );
    expect(
      screen.queryByText(/para recibir las instrucciones y opciones de pago/),
    ).not.toBeInTheDocument();
  });

  it("sin tarjeta aceptada no muestra la opción de tarjeta", () => {
    renderView();
    expect(screen.queryByText("Pago con tarjeta")).not.toBeInTheDocument();
  });
});

describe("BookingSuccessView: solo pasajeros vigentes", () => {
  it("no lista a un acompañante dado de baja y cuenta solo a los activos", () => {
    renderView({
      titularName: "Nuevo Titular",
      passengers: [
        { name: "Eva Torres", isTitular: false, boardingPoint: null, status: "CANCELLED" },
        { name: "Nuevo Titular", isTitular: true, boardingPoint: null, status: "ACTIVE" },
      ],
    });

    expect(screen.getByText("Nuevo Titular")).toBeInTheDocument();
    expect(screen.queryByText("Eva Torres")).not.toBeInTheDocument();
    expect(screen.getByText("Viajeros Registrados (1)")).toBeInTheDocument();
  });

  it("varios acompañantes con baja de uno: titular primero y conteo de activos", () => {
    renderView({
      passengers: [
        { name: "Luis Torres", isTitular: false, boardingPoint: null, status: "ACTIVE" },
        { name: "Eva Torres", isTitular: false, boardingPoint: null, status: "CANCELLED" },
        { name: "Ana Torres", isTitular: true, boardingPoint: null, status: "ACTIVE" },
      ],
    });

    expect(screen.queryByText("Eva Torres")).not.toBeInTheDocument();
    expect(screen.getByText("Viajeros Registrados (2)")).toBeInTheDocument();
    const names = screen.getAllByText(/^(Ana|Luis) Torres$/).map((el) => el.textContent);
    expect(names).toEqual(["Ana Torres", "Luis Torres"]);
  });
});

const statement = (over: { seats?: number; unitPrice?: number; netPaid?: number } = {}) => {
  const seats = over.seats ?? 1;
  const unitPrice = over.unitPrice ?? 2000;
  const total = seats * unitPrice;
  const netPaid = over.netPaid ?? 0;
  return {
    concepts: {
      seats,
      unitPrice,
      baseActive: total,
      charges: [],
      totalObligation: total,
    },
    cash: { paymentsTotal: netPaid, refundsTotal: 0, netPaid },
    balance: total - netPaid,
  };
};

const renderWithStatement = (
  stmt: ReturnType<typeof statement>,
  bookingOver: Record<string, unknown> = {},
) =>
  render(
    <BookingSuccessView
      booking={booking({ totalAmount: stmt.concepts.totalObligation, ...bookingOver })}
      statement={stmt}
      tourInfo={{ title: "Cuetzalan", departureDateTime: "2026-12-20", currency: "MXN" }}
      titularName="Ana Torres"
    />,
  );

describe("BookingSuccessView: Resumen de tu cuenta", () => {
  it("varios lugares: desglose, anticipo de hoy con su monto por persona y restante", () => {
    renderWithStatement(statement({ seats: 2 }), { depositAmount: 1000 });
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("2 lugares × $2,000.00 MXN$4,000.00 MXN");
    expect(summary).toHaveTextContent("Total del viaje$4,000.00 MXN");
    expect(summary).toHaveTextContent("1. Anticipo para confirmar hoy$1,000.00 MXN");
    expect(summary).toHaveTextContent("($500.00 MXN por persona)");
    expect(summary).toHaveTextContent("2. Restante antes o el día del viaje$3,000.00 MXN");
    expect(summary).not.toHaveTextContent("Ya pagaste");
    expect(summary).not.toHaveTextContent(/Movimientos de caja|Pagado neto|Saldo por pagar/);
  });

  it("anticipo = total: sin caja de restante y con «Sin saldo restante»", () => {
    renderWithStatement(statement({ seats: 1 }), { depositAmount: 2000 });
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("1. Anticipo para confirmar hoy$2,000.00 MXN");
    expect(summary).not.toHaveTextContent("2. Restante antes o el día del viaje");
    expect(summary).toHaveTextContent("Sin saldo restante");
  });

  it("el encabezado de métodos de pago no lleva la píldora «Paso 2»", () => {
    renderWithStatement(statement({ seats: 2 }), { depositAmount: 1000 });
    expect(screen.queryByText("Paso 2")).not.toBeInTheDocument();
  });

  it("1 lugar: sin «por persona»", () => {
    renderWithStatement(statement({ seats: 1 }), { depositAmount: 500 });
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("1 lugar × $2,000.00 MXN");
    expect(summary).not.toHaveTextContent("por persona");
  });

  it("abono parcial: el anticipo pendiente baja y se muestra lo pagado", () => {
    renderWithStatement(statement({ seats: 2, netPaid: 400 }), { depositAmount: 1000 });
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("Ya pagaste$400.00 MXN");
    expect(summary).toHaveTextContent("1. Anticipo para confirmar hoy$600.00 MXN");
    expect(summary).toHaveTextContent("2. Restante antes o el día del viaje$3,000.00 MXN");
  });

  it("sin anticipo: sin bloque 1, solo el total a pagar", () => {
    renderWithStatement(statement({ seats: 2 }), { depositAmount: null });
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).not.toHaveTextContent("Anticipo para confirmar");
    expect(summary).toHaveTextContent("Total a pagar$4,000.00 MXN");
  });

  it("USD: importes en la divisa del tour", () => {
    render(
      <BookingSuccessView
        booking={booking({ totalAmount: 400, depositAmount: 100 })}
        statement={statement({ seats: 2, unitPrice: 200 })}
        tourInfo={{ title: "Cuetzalan", departureDateTime: "2026-12-20", currency: "USD" }}
        titularName="Ana Torres"
      />,
    );
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("1. Anticipo para confirmar hoy$100.00 USD");
    expect(summary).toHaveTextContent("($50.00 USD por persona)");
  });

  it("sin statement (API anterior): total y anticipo del booking, sin desglose de lugares", () => {
    renderView();
    const summary = screen.getByRole("region", { name: "Resumen de tu cuenta" });
    expect(summary).toHaveTextContent("1. Anticipo para confirmar hoy$500.00 MXN");
    expect(summary).toHaveTextContent("2. Restante antes o el día del viaje$2,500.00 MXN");
    expect(summary).not.toHaveTextContent("×");
  });

  it("una sola insignia de estado (la del encabezado)", () => {
    renderView();
    expect(screen.getAllByText(/anticipo pendiente/i)).toHaveLength(1);
  });

  it("cuentas: beneficiario completo, CLABE en una línea, botón táctil y nota del concepto", async () => {
    renderView({
      bankAccounts: [{ ...BBVA, accountHolder: "Viajes y Excursiones de Xalapa SA de CV" }],
    });
    expect(screen.getByText("Viajes y Excursiones de Xalapa SA de CV").className).toMatch(
      /break-words/,
    );
    expect(screen.getByText("012 345 67890123456 7").className).toMatch(/whitespace-nowrap/);
    const button = screen.getByRole("button", { name: "Copiar CLABE Interbancaria" });
    expect(button).toHaveTextContent("Copiar CLABE");
    expect(button.className).toMatch(/h-11/);
    await userEvent.click(button);
    expect(await screen.findByText("¡Copiada!")).toBeInTheDocument();
    expect(
      screen.getByText(
        /En el concepto de pago escribe tu nombre o tu WhatsApp para identificar tu depósito rápido\./,
      ),
    ).toBeInTheDocument();
  });
});
