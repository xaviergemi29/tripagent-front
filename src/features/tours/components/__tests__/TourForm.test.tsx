import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TourForm } from "../TourForm";
import { TOUR_FORM_COPY } from "../../constants/copy";
import type { TourOutput } from "../../schemas/tour.schema";

// --- Dobles de prueba -------------------------------------------------------------------------
// TourForm usa el router de Next (no existe fuera de la app) y hooks de React Query: se simulan
// en el módulo real donde viven (`hooks/useTours`, `settings/hooks/useAgency`).
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));

const createTour = vi.fn();
const updateTour = vi.fn();
const uploadBrochure = vi.fn();
vi.mock("../../hooks/useTours", () => ({
  useCreateTour: () => ({ mutateAsync: createTour, isPending: false }),
  useUpdateTour: () => ({ mutateAsync: updateTour, isPending: false }),
  useUploadTourBrochure: () => ({ mutateAsync: uploadBrochure, isPending: false }),
  extractTourId: (response: { id?: string } | undefined) => response?.id,
}));

const AGENCY_WITH_CLABE = {
  bankAccounts: [
    {
      id: "0b8f3a6e-2c1d-4e5f-9a8b-7c6d5e4f3a2b",
      position: 1,
      bankName: "BBVA",
      accountHolder: "Bruji Tours SA",
      clabeNumber: "012180001234567891",
      cardNumber: "4152313412345678",
    },
  ],
};
// Mutable por prueba: con o sin cuentas bancarias (regla 22).
let agencyData: Record<string, unknown> = AGENCY_WITH_CLABE;
const saveBankAccount = vi.fn();
vi.mock("@/features/settings/hooks/useAgency", () => ({
  useAgency: () => ({ data: agencyData }),
}));
vi.mock("@/features/settings/hooks/useBankAccounts", () => ({
  useCreateBankAccount: () => ({ mutate: saveBankAccount, isPending: false }),
  useUpdateBankAccount: () => ({ mutate: vi.fn(), isPending: false }),
}));

const toastWarning = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: (...a: unknown[]) => toastWarning(...a),
  },
}));

// --- Datos ------------------------------------------------------------------------------------
const TOUR_ID = "5f0c7a52-1f5e-4a8e-9a3b-2c1d0e9f8a7b";

const savedTour = (overrides: Partial<TourOutput> = {}): TourOutput =>
  ({
    id: TOUR_ID,
    title: "Zacatlán de las manzanas",
    description: "Recorrido por el pueblo mágico",
    transportModality: "TRANSPORT_INCLUDED",
    price: 1200,
    depositPerPerson: 500,
    currency: "MXN",
    departureDateTime: "2027-01-10",
    returnDate: null,
    maxCapacity: 20,
    staffCapacity: 1,
    isActive: true,
    acceptsBankTransfer: true,
    acceptsCreditCard: false,
    postPaymentInstructions: "",
    acceptsCash: false,
    cashInstructions: null,
    boardingPoints: [
      { id: "8a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d", location: "Plaza Central", time: "06:00" },
    ],
    brochureUrl: null,
    destinationType: "NATIONAL",
    hasPayments: false,
    ...overrides,
  }) as TourOutput;

const submitButton = (name: string = TOUR_FORM_COPY.actions.submit) =>
  screen.getByRole("button", { name });
const nextButton = () => screen.getByRole("button", { name: /Siguiente/ });

// Reloj controlable: "Guardar" ignora el envío justo después de llegar al último paso.
let now = 1_800_000_000_000;

type User = ReturnType<typeof userEvent.setup>;

/** Paso 1 (Excursión y Cupo) con los datos mínimos válidos, y "Siguiente". */
async function completeStep1(user: User) {
  await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
  fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
  await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "20");
  await user.click(nextButton());
  await screen.findByRole("button", { name: /Añadir Parada/ });
}

/** Paso 2 (Transporte y Abordaje) con una parada, y "Siguiente". */
async function completeStep2(user: User) {
  await user.type(screen.getByPlaceholderText("Ej. Oxxo Tec, Veracruz"), "Plaza Central");
  await user.click(nextButton());
  await screen.findByLabelText(/Precio total por pasajero/);
}

/** Paso 3 (Finanzas) con precio y Transferencia, y "Siguiente" hasta el último paso. */
async function completeStep3(user: User) {
  await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
  await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
  await user.click(nextButton());
  await screen.findByText("Resumen antes de guardar");
  // Pasada la ventana en la que se ignora un clic rezagado de "Siguiente".
  now += 1_000;
}

async function goToFinance(user: User) {
  await completeStep1(user);
  await completeStep2(user);
}

/** Recorre los 4 pasos con un tour válido (pago por Transferencia). */
async function fillValidTour(user: User) {
  await goToFinance(user);
  await completeStep3(user);
}

/** Al editar todos los pasos están completos: se abre cualquiera desde la barra. */
const openStep = (user: User, step: number) =>
  user.click(screen.getByRole("button", { name: new RegExp(`^Paso ${step}:`) }));

beforeEach(() => {
  vi.clearAllMocks();
  now = 1_800_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  agencyData = AGENCY_WITH_CLABE;
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001/api");
});

// --- Pruebas ----------------------------------------------------------------------------------
describe("TourForm — wizard de 4 pasos", () => {
  it("abre en el Paso 1 con sus campos y el stepper con los 4 pasos", () => {
    render(<TourForm />);

    expect(screen.getByRole("button", { name: "Paso 1: Excursión y Cupo" })).toHaveAttribute(
      "aria-current",
      "step",
    );
    for (const title of [
      "Transporte y Abordaje",
      "Finanzas y Medios de Pago",
      "Instrucciones y Folleto",
    ]) {
      expect(screen.getByRole("button", { name: new RegExp(title) })).toBeDisabled();
    }
    expect(screen.getByLabelText(/Nombre del Tour/)).toBeInTheDocument();
    expect(
      screen.getByLabelText(new RegExp(TOUR_FORM_COPY.fields.description.replace(/[()]/g, "\\$&"))),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Fecha de Salida/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Lugares bloqueados para staff/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Nacional/ })).toBeInTheDocument();
    // Los campos de otros pasos no se muestran.
    expect(screen.queryByLabelText(/Precio total por pasajero/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Anterior/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: TOUR_FORM_COPY.actions.reset })).toBeEnabled();
  });

  it("'Siguiente' valida solo el paso actual: con errores no avanza y los marca", async () => {
    const user = userEvent.setup();
    render(<TourForm />);

    await user.click(nextButton());

    expect(await screen.findByText(/al menos 5 caracteres/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del Tour/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paso 1: Excursión y Cupo" })).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  it("Enter en un campo de un paso intermedio valida el paso, no guarda", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Corto{Enter}");
    expect(createTour).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Nombre del Tour/)).toBeInTheDocument();
  });

  it("los pasos completados se marcan y se puede volver a ellos desde la barra", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await completeStep1(user);

    const step1 = screen.getByRole("button", { name: "Paso 1: Excursión y Cupo (completado)" });
    await user.click(step1);
    expect(screen.getByLabelText(/Nombre del Tour/)).toHaveValue("Cascadas de Cuetzalan");

    await user.click(nextButton());
    await user.click(screen.getByRole("button", { name: /Anterior/ }));
    expect(screen.getByLabelText(/Nombre del Tour/)).toBeInTheDocument();
  });

  it("Paso 2: llegada independiente explica que no hay paradas y pide el punto de reunión", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.click(screen.getByRole("radio", { name: /Hiking \/ Llegada independiente/ }));
    await user.type(screen.getByLabelText(/Cupo máximo de participantes/), "20");
    await user.click(nextButton());

    expect(await screen.findByText("2. Punto de Encuentro")).toBeInTheDocument();
    expect(
      screen.getByText(/aparecerán en el folleto público y en el pase de tus participantes/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Añadir Parada/ })).toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText("Ej. Caseta Parque Nacional Cofre de Perote"),
      "Refugio 1",
    );
    await user.click(nextButton());
    expect(await screen.findByLabelText(/Precio total por pasajero/)).toBeInTheDocument();
  });

  it("Paso 4: muestra el resumen del tour antes de guardar", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await fillValidTour(user);

    const summary = screen.getByRole("region", { name: "Resumen antes de guardar" });
    expect(summary).toHaveTextContent("Cascadas de Cuetzalan");
    expect(summary).toHaveTextContent("14 de febrero");
    expect(summary).toHaveTextContent("20 lugares");
    expect(summary).toHaveTextContent("$1,200.00 MXN");
    expect(submitButton()).toBeEnabled();
  });
});

describe("TourForm — finanzas", () => {
  it("recién abierto no marca el precio en rojo; el error aparece al tocarlo", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    expect(screen.queryByText("El precio debe ser mayor a 0")).not.toBeInTheDocument();

    const price = screen.getByLabelText(/Precio total por pasajero/);
    fireEvent.change(price, { target: { value: "100" } });
    fireEvent.change(price, { target: { value: "" } });
    expect(await screen.findByText("El precio debe ser mayor a 0")).toBeInTheDocument();
  });

  it("los campos numéricos no pegan lo escrito a un 0 y aceptan un anticipo de 0.5", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    const staff = screen.getByLabelText(/Lugares bloqueados para staff/) as HTMLInputElement;
    const capacity = screen.getByLabelText(/Capacidad total de la unidad/) as HTMLInputElement;
    expect(staff.value).toBe("");
    fireEvent.change(staff, { target: { value: "2" } });
    expect(staff.value).toBe("2");
    fireEvent.change(capacity, { target: { value: "20" } });
    fireEvent.change(capacity, { target: { value: "" } });
    expect(capacity.value).toBe("");
    fireEvent.change(staff, { target: { value: "" } });

    await goToFinance(user);
    const deposit = screen.getByLabelText(/Anticipo/) as HTMLInputElement;
    fireEvent.change(deposit, { target: { value: "0" } });
    expect(deposit.value).toBe("0");
    fireEvent.change(deposit, { target: { value: "0.5" } });
    expect(deposit.value).toBe("0.5");
  });

  it("el aviso de anticipo cambia con $0, anticipo parcial y pago completo", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);

    // $0: pago completo al apartar.
    expect(screen.getByText("Sin anticipo (Pago completo al apartar)")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Al dejar el anticipo en \$0\.00 MXN, el cliente cubrirá el 100% del viaje para confirmar su lugar\./,
      ),
    ).toBeInTheDocument();

    // Parcial: aparta con el anticipo y liquida el resto.
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    fireEvent.change(screen.getByLabelText(/Anticipo por pasajero/), { target: { value: "300" } });
    expect(screen.getByText("Apartado con anticipo")).toBeInTheDocument();
    expect(
      screen.getByText(
        /El cliente aparta con \$300\.00 MXN por persona y liquida los \$900\.00 MXN restantes antes del viaje\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sin anticipo \(Pago completo/)).not.toBeInTheDocument();

    // Igual al precio: 100% al apartar.
    fireEvent.change(screen.getByLabelText(/Anticipo por pasajero/), { target: { value: "1200" } });
    expect(screen.getByText("Anticipo igual al precio total")).toBeInTheDocument();
    expect(
      screen.getByText(
        /El cliente pagará el 100% \(\$1,200\.00 MXN\) desde el momento de apartar\./,
      ),
    ).toBeInTheDocument();
  });

  it("los métodos de cobro se marcan como obligatorios y se explican", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);

    expect(screen.getByText(/Métodos de cobro habilitados/)).toHaveTextContent("*");
    expect(
      screen.getByText(
        "Selecciona al menos una opción. Tus viajeros la verán en su enlace de reserva.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Precio total por pasajero/)).toHaveAttribute(
      "placeholder",
      "0.00",
    );
  });

  it("Transferencia muestra las cuentas bancarias de la agencia, con la tarjeta enmascarada", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);

    expect(screen.queryByText("CLABE 012 180 00123456789 1")).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    expect(screen.getByText("CLABE 012 180 00123456789 1")).toBeInTheDocument();
    expect(screen.getByText("Tarjeta •••• 5678")).toBeInTheDocument();
  });

  it("Tarjeta muestra un aviso informativo azul y Efectivo exige instrucciones", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);

    await user.click(screen.getByRole("checkbox", { name: "Tarjeta" }));
    expect(screen.queryByPlaceholderText("https://...")).not.toBeInTheDocument();
    expect(screen.getByText("Cobro con tarjeta habilitado")).toBeInTheDocument();
    expect(
      screen.getByText(/podrán escribirte por WhatsApp/).closest('[role="alert"]'),
    ).not.toBeNull();

    await user.click(screen.getByRole("checkbox", { name: "Efectivo" }));
    expect(screen.getByPlaceholderText("Ej. Paga directo al abordar")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Tarjeta" }));
    expect(screen.queryByText(/te escribirán por WhatsApp/)).not.toBeInTheDocument();
  });

  it("sin ningún método de cobro no avanza del Paso 3 y lo explica ahí", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    await user.click(nextButton());

    expect(await screen.findByText(/método de cobro/)).toBeInTheDocument();
    expect(screen.queryByText("Resumen antes de guardar")).not.toBeInTheDocument();
  });
});

describe("TourForm — guardar", () => {
  it("con datos válidos crea el tour (vacíos → null) y regresa al listado", async () => {
    createTour.mockResolvedValue({ id: TOUR_ID });
    const user = userEvent.setup();
    render(<TourForm />);

    await fillValidTour(user);
    await user.click(submitButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tours"));
    expect(createTour).toHaveBeenCalledTimes(1);
    expect(createTour.mock.calls[0]?.[0]).toMatchObject({
      title: "Cascadas de Cuetzalan",
      departureDateTime: "2027-02-14",
      price: 1200,
      maxCapacity: 20,
      destinationType: "NATIONAL",
      transportModality: "TRANSPORT_INCLUDED",
      acceptsBankTransfer: true,
      boardingPoints: [expect.objectContaining({ location: "Plaza Central" })],
      cashInstructions: null,
      postPaymentInstructions: null,
      returnDate: null,
    });
    expect(uploadBrochure).not.toHaveBeenCalled();
  });

  it("si el folleto falla después de crear, lleva a la edición del tour nuevo (sin duplicarlo)", async () => {
    createTour.mockResolvedValue({ id: TOUR_ID });
    uploadBrochure.mockRejectedValue(new Error("Error al subir"));
    const user = userEvent.setup();
    const { container } = render(<TourForm />);

    await fillValidTour(user);
    const pdf = new File(["%PDF"], "itinerario.pdf", { type: "application/pdf" });
    await user.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, pdf);
    await user.click(submitButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith(`/tours/${TOUR_ID}/edit`));
    expect(createTour).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalledWith("/tours");
    expect(toastWarning).toHaveBeenCalledWith(
      "El tour se guardó, pero el folleto no se subió",
      expect.anything(),
    );
  });

  it("Limpiar regresa los campos, el PDF y el wizard al Paso 1", async () => {
    const user = userEvent.setup();
    const { container } = render(<TourForm />);

    await fillValidTour(user);
    const pdf = new File(["%PDF"], "itinerario.pdf", { type: "application/pdf" });
    await user.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, pdf);
    expect(screen.getAllByText("itinerario.pdf").length).toBeGreaterThan(0);

    // En el último paso "Limpiar formulario" no se ofrece (evita un clic junto a "Guardar").
    expect(
      screen.queryByRole("button", { name: TOUR_FORM_COPY.actions.reset }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Anterior/ }));
    await user.click(screen.getByRole("button", { name: TOUR_FORM_COPY.actions.reset }));
    // Con cambios capturados pide confirmación antes de borrar.
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Limpiar formulario" }));

    expect(screen.getByLabelText(/Nombre del Tour/)).toHaveValue("");
    expect(screen.getByRole("button", { name: /Paso 4: Instrucciones/ })).toBeDisabled();
  });
});

describe("TourForm — 'Siguiente' en el Paso 3 nunca guarda", () => {
  it("crear: muestra el Paso 4, no llama a createTour y 'Guardar' es otro nodo", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));

    const next = nextButton();
    await user.click(next);
    await screen.findByText("Resumen antes de guardar");

    const save = submitButton();
    expect(save).not.toBe(next);
    expect(save).toHaveAttribute("type", "submit");
    expect(createTour).not.toHaveBeenCalled();
  });

  it("crear: un segundo clic inmediato sobre la misma posición no guarda", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    await user.click(nextButton());
    await screen.findByText("Resumen antes de guardar");

    await user.click(submitButton()); // sin esperar: sigue dentro de la ventana
    expect(createTour).not.toHaveBeenCalled();
    expect(screen.getByText("Resumen antes de guardar")).toBeInTheDocument();
  });

  it("editar: 'Siguiente' en el Paso 3 muestra el Paso 4 sin llamar a updateTour", async () => {
    const user = userEvent.setup();
    render(<TourForm tour={savedTour()} />);
    await openStep(user, 3);
    const next = nextButton();
    await user.click(next);

    await screen.findByText("Resumen antes de guardar");
    expect(submitButton("Guardar Cambios")).not.toBe(next);
    await user.click(submitButton("Guardar Cambios"));
    expect(updateTour).not.toHaveBeenCalled();
  });
});

describe("TourForm — edición", () => {
  it("todos los pasos están completos y se guarda desde el último", async () => {
    updateTour.mockResolvedValue({ id: TOUR_ID });
    const user = userEvent.setup();
    render(<TourForm tour={savedTour()} />);

    const title = screen.getByLabelText(/Nombre del Tour/);
    await user.clear(title);
    await user.type(title, "Zacatlán y Chignahuapan");
    await openStep(user, 4);
    await user.click(submitButton("Guardar Cambios"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tours"));
    expect(updateTour).toHaveBeenCalledWith({
      tourId: TOUR_ID,
      tourData: expect.objectContaining({
        title: "Zacatlán y Chignahuapan",
        removeBrochure: false,
      }),
    });
  });

  const staffConflict = (allocations: object) => ({
    status: 409,
    code: "STAFF_ALLOCATIONS_EXCEED_CAPACITY",
    message: "No puedes reducir los lugares de staff.",
    staffAllocations: allocations,
  });
  const bed = (roomId: string, slotIndex: number, roomLabel: string, bedLabel: string) => ({
    roomId,
    slotIndex,
    roomLabel,
    bedLabel,
  });

  async function submitEdit(user: ReturnType<typeof userEvent.setup>, staffCapacity = 3) {
    render(<TourForm tour={savedTour({ staffCapacity })} />);
    await openStep(user, 4);
    await user.click(submitButton("Guardar Cambios"));
    return screen.findByRole("dialog");
  }

  it("409 solo de asientos: elige exactamente los que sobran y reenvía releaseStaffSeats", async () => {
    updateTour.mockReset();
    updateTour
      .mockRejectedValueOnce(
        staffConflict({
          requestedStaffCapacity: 1,
          seats: { assignedCount: 3, requiredCount: 2, releasableSeatLabels: ["9", "4", "7"] },
          hotels: [],
        }),
      )
      .mockResolvedValueOnce({ id: TOUR_ID });
    const user = userEvent.setup();
    const dialog = await submitEdit(user);
    expect(dialog).toHaveTextContent("Libera asientos de staff");
    expect(dialog).toHaveTextContent("Elige 2 asientos para liberarlos aquí mismo");
    const confirm = screen.getByRole("button", { name: /Liberar y guardar/ });
    expect(confirm).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "Asiento 9" }));
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Asiento 4" }));
    expect(confirm).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: "Asiento 7" })).toBeDisabled();
    await user.click(confirm);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tours"));
    expect(updateTour).toHaveBeenLastCalledWith({
      tourId: TOUR_ID,
      tourData: expect.objectContaining({ removeBrochure: false }),
      releaseStaffSeats: ["4", "9"],
    });
  });

  it("409 solo de un hotel: elige la cama y reenvía releaseStaffLodgingSlots (sin asientos)", async () => {
    updateTour.mockReset();
    updateTour
      .mockRejectedValueOnce(
        staffConflict({
          requestedStaffCapacity: 1,
          seats: null,
          hotels: [
            {
              hotelId: "h1",
              hotelName: "Hotel Xalapa",
              assignedCount: 2,
              requiredCount: 1,
              beds: [
                bed("r1", 1, "Hab. 101", "Cama individual 1"),
                bed("r1", 2, "Hab. 101", "Cama individual 2"),
              ],
            },
          ],
        }),
      )
      .mockResolvedValueOnce({ id: TOUR_ID });
    const user = userEvent.setup();
    const dialog = await submitEdit(user, 2);
    expect(dialog).toHaveTextContent("Libera camas de staff");
    expect(dialog).toHaveTextContent(
      "Tienes 2 camas asignadas al staff en Hotel Xalapa y quieres bajar el cupo a 1. Elige 1 cama para liberarla aquí mismo",
    );
    expect(dialog).not.toHaveTextContent("croquis");
    const confirm = screen.getByRole("button", { name: /Liberar y guardar/ });
    expect(confirm).toBeDisabled();
    // Selección única: elegir otra reemplaza a la anterior.
    await user.click(
      screen.getByRole("checkbox", { name: "Hotel Xalapa: Hab. 101 · Cama individual 1" }),
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Hotel Xalapa: Hab. 101 · Cama individual 2" }),
    );
    expect(screen.getByText("Se liberará 1 cama en Hotel Xalapa.")).toBeInTheDocument();
    await user.click(confirm);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tours"));
    expect(updateTour).toHaveBeenLastCalledWith({
      tourId: TOUR_ID,
      tourData: expect.objectContaining({ removeBrochure: false }),
      releaseStaffLodgingSlots: [{ roomId: "r1", slotIndex: 2 }],
    });
  });

  it("409 de asientos y dos hoteles: cada bloque exige su cantidad y se envía todo junto", async () => {
    updateTour.mockReset();
    updateTour
      .mockRejectedValueOnce(
        staffConflict({
          requestedStaffCapacity: 1,
          seats: { assignedCount: 2, requiredCount: 1, releasableSeatLabels: ["1", "4"] },
          hotels: [
            {
              hotelId: "h1",
              hotelName: "Hotel Xalapa",
              assignedCount: 3,
              requiredCount: 2,
              beds: [
                bed("r1", 1, "Hab. 101", "Cama 1"),
                bed("r1", 2, "Hab. 101", "Cama 2"),
                bed("r2", 1, "Hab. 102", "Cama 1"),
              ],
            },
            {
              hotelId: "h2",
              hotelName: "Hotel Mar",
              assignedCount: 2,
              requiredCount: 1,
              beds: [bed("r9", 1, "Hab. 5", "Cama 1"), bed("r9", 2, "Hab. 5", "Cama 2")],
            },
          ],
        }),
      )
      .mockResolvedValueOnce({ id: TOUR_ID });
    const user = userEvent.setup();
    const dialog = await submitEdit(user, 3);
    expect(dialog).toHaveTextContent("Libera lugares de staff");
    expect(dialog).toHaveTextContent("hay lugares asignados que superan ese límite");
    const confirm = screen.getByRole("button", { name: /Liberar y guardar/ });

    await user.click(screen.getByRole("checkbox", { name: "Asiento 4" }));
    await user.click(screen.getByRole("checkbox", { name: "Hotel Xalapa: Hab. 101 · Cama 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Hotel Xalapa: Hab. 102 · Cama 1" }));
    // Tope por hotel: la tercera cama de Xalapa queda bloqueada; Hotel Mar sigue libre.
    expect(
      screen.getByRole("checkbox", { name: "Hotel Xalapa: Hab. 101 · Cama 2" }),
    ).toBeDisabled();
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Hotel Mar: Hab. 5 · Cama 2" }));
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tours"));
    expect(updateTour).toHaveBeenLastCalledWith({
      tourId: TOUR_ID,
      tourData: expect.objectContaining({ removeBrochure: false }),
      releaseStaffSeats: ["4"],
      releaseStaffLodgingSlots: [
        { roomId: "r1", slotIndex: 1 },
        { roomId: "r2", slotIndex: 1 },
        { roomId: "r9", slotIndex: 2 },
      ],
    });
  });

  it("409 de staff sin asientos liberables: lo explica y no ofrece liberar", async () => {
    updateTour.mockReset();
    updateTour.mockRejectedValueOnce(
      staffConflict({
        requestedStaffCapacity: 0,
        seats: { assignedCount: 1, requiredCount: 1, releasableSeatLabels: [] },
        hotels: [],
      }),
    );
    const user = userEvent.setup();
    await submitEdit(user, 1);
    expect(screen.queryByRole("button", { name: /Liberar y guardar/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Volver al formulario" }));
    expect(push).not.toHaveBeenCalled();
  });

  it("si tras liberar la API devuelve otro 409 de staff, el diálogo se actualiza con lo que falta", async () => {
    updateTour.mockReset();
    updateTour
      .mockRejectedValueOnce(
        staffConflict({
          requestedStaffCapacity: 1,
          seats: { assignedCount: 2, requiredCount: 1, releasableSeatLabels: ["1", "4"] },
          hotels: [],
        }),
      )
      .mockRejectedValueOnce(
        staffConflict({
          requestedStaffCapacity: 1,
          seats: null,
          hotels: [
            {
              hotelId: "h1",
              hotelName: "Hotel Xalapa",
              assignedCount: 2,
              requiredCount: 1,
              beds: [bed("r1", 1, "Hab. 101", "Cama 1"), bed("r1", 2, "Hab. 101", "Cama 2")],
            },
          ],
        }),
      );
    const user = userEvent.setup();
    await submitEdit(user, 2);
    await user.click(screen.getByRole("checkbox", { name: "Asiento 4" }));
    await user.click(screen.getByRole("button", { name: /Liberar y guardar/ }));
    expect(await screen.findByText("Libera camas de staff")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("con unidad asignada muestra su límite y marca la capacidad que lo supera (solo si cambió)", async () => {
    const user = userEvent.setup();
    render(
      <TourForm
        tour={savedTour({
          maxCapacity: 14,
          vehicle: { id: "v1", name: "Sprinter 14", passengerSeats: 14 },
        })}
      />,
    );
    expect(
      screen.getByText(
        "Unidad asignada: Sprinter 14 (14 asientos). La capacidad total del tour no puede superar este límite.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Ej. 1 (guía)")).toBeInTheDocument();

    const capacity = screen.getByLabelText(/Capacidad total de la unidad/);
    await user.clear(capacity);
    await user.type(capacity, "20");
    expect(
      await screen.findByText(
        "La capacidad no puede superar los 14 asientos de la unidad asignada (Sprinter 14). Cambia primero el vehículo en el Centro de Control.",
      ),
    ).toBeInTheDocument();
  });

  it("con unidad asignada la modalidad no se puede cambiar y se explica por qué", () => {
    render(
      <TourForm
        tour={savedTour({ vehicle: { id: "v1", name: "Sprinter 14", passengerSeats: 14 } })}
      />,
    );
    expect(screen.getByRole("radio", { name: /Hiking \/ Llegada independiente/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Tour con Transporte/ })).toBeDisabled();
    expect(
      screen.getByText(
        "Este tour ya tiene un vehículo asignado (Sprinter 14). No se puede cambiar a Llegada independiente.",
      ),
    ).toBeInTheDocument();
  });

  it("'Descartar cambios' aparece solo con cambios y restaura el tour guardado", async () => {
    const user = userEvent.setup();
    render(<TourForm tour={savedTour()} />);
    expect(screen.queryByRole("button", { name: "Descartar cambios" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpiar formulario" })).not.toBeInTheDocument();

    const title = screen.getByLabelText(/Nombre del Tour/);
    const original = (title as HTMLInputElement).value;
    await user.type(title, " editado");
    await user.click(await screen.findByRole("button", { name: "Descartar cambios" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Descartar cambios" }));

    expect(screen.getByLabelText(/Nombre del Tour/)).toHaveValue(original);
    expect(screen.queryByRole("button", { name: "Descartar cambios" })).not.toBeInTheDocument();
  });

  it("409 MAX_CAPACITY_EXCEEDS_VEHICLE: vuelve al Paso 1 y marca la capacidad", async () => {
    updateTour.mockReset();
    updateTour.mockRejectedValueOnce({
      status: 409,
      code: "MAX_CAPACITY_EXCEEDS_VEHICLE",
      message: "La unidad asignada tiene 14 asientos…",
      passengerSeats: 14,
      requestedMaxCapacity: 20,
    });
    const user = userEvent.setup();
    render(
      <TourForm
        tour={savedTour({ vehicle: { id: "v1", name: "Sprinter 14", passengerSeats: 14 } })}
      />,
    );
    await openStep(user, 4);
    await user.click(submitButton("Guardar Cambios"));

    expect(
      await screen.findByText(
        /La capacidad no puede superar los 14 asientos de la unidad asignada/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del Tour/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("sin unidad asignada no muestra el límite", () => {
    render(<TourForm tour={savedTour({ vehicle: null })} />);
    expect(screen.queryByText(/Unidad asignada:/)).not.toBeInTheDocument();
  });

  it("con pagos registrados congela la moneda y el precio", async () => {
    const user = userEvent.setup();
    render(<TourForm tour={savedTour({ hasPayments: true })} />);
    await openStep(user, 3);

    expect(screen.getByText(/Moneda y precio congelados/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Precio total por pasajero/)).toBeDisabled();
    expect(screen.getByRole("radio", { name: /USD/ })).toBeDisabled();
    expect(screen.getByLabelText(/Anticipo por pasajero/)).toBeEnabled();
  });

  it("abre el folleto guardado en el origen de la API, fuera de /api", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const user = userEvent.setup();
    render(<TourForm tour={savedTour({ brochureUrl: "/uploads/brochures/tour-1.pdf" })} />);
    await openStep(user, 4);

    await user.click(screen.getByRole("button", { name: /Ver \/ Descargar/ }));

    expect(open).toHaveBeenCalledWith(
      "http://localhost:3001/public/uploads/brochures/tour-1.pdf",
      "_blank",
    );
  });

  it("si el tour guardado no cumple una regla, al guardar lleva al paso con el error", async () => {
    // Guardado por API sin ningún método de cobro: la UI exige al menos uno.
    const user = userEvent.setup();
    render(<TourForm tour={savedTour({ acceptsBankTransfer: false })} />);
    await openStep(user, 4);

    expect(
      await screen.findByText("Completa o corrige los campos marcados para poder guardar."),
    ).toBeInTheDocument();
    await user.click(submitButton("Guardar Cambios"));

    expect(await screen.findByLabelText(/Precio total por pasajero/)).toBeInTheDocument();
    expect(updateTour).not.toHaveBeenCalled();
  });
});

// OBS-038 (decisión del PM, 2026-11-17): la CLABE se pide cuando el operador activa la
// transferencia, sin sacarlo del formulario; solo transferencia sin CLABE no se puede guardar.
describe("TourForm — transferencia sin CLABE en la agencia", () => {
  const AGENCY_WITHOUT_CLABE = { bankAccounts: [] };

  it("sin cuentas no hay enlace de salida a Configuración; con cuentas abre en otra pestaña", async () => {
    agencyData = AGENCY_WITHOUT_CLABE;
    const user = userEvent.setup();
    const { unmount } = render(<TourForm />);
    await goToFinance(user);
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    expect(screen.getByText("Datos bancarios para transferencia")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Editar en Configuración/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Configurados en Ajustes/i)).not.toBeInTheDocument();
    unmount();

    agencyData = AGENCY_WITH_CLABE;
    render(<TourForm />);
    await goToFinance(user);
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    const link = screen.getByRole("link", { name: /Editar en Configuración/ });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("Datos bancarios oficiales de tu agencia")).toBeInTheDocument();
  });

  it("avisa debajo de Transferencia y abre el modal sin perder lo capturado", async () => {
    agencyData = AGENCY_WITHOUT_CLABE;
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);

    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    expect(
      screen.getByText(
        /Aún no has configurado tu cuenta bancaria\. Tus viajeros no verán a dónde transferir/,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Configurar cuenta ahora" }));
    expect(await screen.findByText("Agregar cuenta bancaria")).toBeInTheDocument();
    // Sin errores antes de interactuar (el foco automático no marca el campo en rojo).
    expect(screen.getByLabelText("Banco *")).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(/obligatorio/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Banco *"), "BBVA");
    await user.type(screen.getByLabelText("Titular de la cuenta *"), "Bruji Tours SA");
    await user.type(screen.getByLabelText("CLABE interbancaria *"), "012 180 001234567891");
    await user.click(screen.getByRole("button", { name: "Guardar cuenta bancaria" }));

    await waitFor(() => expect(saveBankAccount).toHaveBeenCalledTimes(1));
    expect(saveBankAccount.mock.calls[0]?.[0]).toEqual({
      bankName: "BBVA",
      accountHolder: "Bruji Tours SA",
      clabeNumber: "012180001234567891",
      cardNumber: null,
    });
    expect(createTour).not.toHaveBeenCalled(); // el modal no envía el formulario del tour
    await user.keyboard("{Escape}");
    await openStep(user, 1);
    expect(screen.getByLabelText(/Nombre del Tour/)).toHaveValue("Cascadas de Cuetzalan");
  });

  it("solo transferencia y sin CLABE: no avanza del Paso 3 y explica qué hacer", async () => {
    agencyData = AGENCY_WITHOUT_CLABE;
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    await user.click(nextButton());

    // Un solo aviso (banner ámbar con "Configurar cuenta ahora"), sin repetir el error en rojo.
    expect(
      await screen.findByText(/Aún no has configurado tu cuenta bancaria/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configurar cuenta ahora" })).toBeInTheDocument();
    expect(screen.queryByText("Resumen antes de guardar")).not.toBeInTheDocument();
  });

  it("con efectivo también activo sí se guarda aunque falte la CLABE", async () => {
    agencyData = AGENCY_WITHOUT_CLABE;
    createTour.mockResolvedValue({ id: TOUR_ID });
    const user = userEvent.setup();
    render(<TourForm />);
    await goToFinance(user);
    await user.type(screen.getByLabelText(/Precio total por pasajero/), "1200");
    await user.click(screen.getByRole("checkbox", { name: "Transferencia" }));
    await user.click(screen.getByRole("checkbox", { name: "Efectivo" }));
    await user.type(
      screen.getByPlaceholderText("Ej. Paga directo al abordar"),
      "Pagar en la oficina del centro",
    );
    await user.click(nextButton());
    await screen.findByText("Resumen antes de guardar");
    now += 1_000;

    await user.click(submitButton());
    await waitFor(() => expect(createTour).toHaveBeenCalledTimes(1));
    expect(createTour.mock.calls[0]?.[0]).toMatchObject({
      acceptsBankTransfer: true,
      acceptsCash: true,
    });
  });
});
