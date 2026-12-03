import { PASSENGER_ROLE, type PassengerRole } from "@/shared/constants/domain.constants";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  CLEARED_NOTICE,
  OTHER_PERSON_BUTTON,
  TransferPassengerModal,
} from "@/features/tour-dashboard/components/passengers/TransferPassengerModal";
import { MINOR_HOLDER_ERROR } from "@/shared/utils/tour-date.util";
import { TRANSFER_MINOR_HOLDER_MESSAGE } from "@/features/tour-dashboard/utils/transfer-error.util";

// Aísla el modal de la red: capturamos lo que se enviaría a PATCH /bookings/:bookingId/transfer.
const mutate = vi.fn();
vi.mock("../../hooks/useTourDashboard", () => ({
  useTransferPassenger: () => ({ mutate, isPending: false }),
}));

const lookupTraveler = vi.fn();
vi.mock("@/features/travelers/hooks/useTravelers", () => ({
  useTravelerLookup: () => ({ lookupTraveler }),
}));

const POINT_A = {
  id: "11111111-1111-4111-8111-111111111111",
  location: "Plaza Xalapa",
  time: "06:00",
};
const POINT_B = {
  id: "22222222-2222-4222-8222-222222222222",
  location: "Las Ánimas",
  time: "06:30",
};
let tourBoardingPoints: (typeof POINT_A)[] = [];
vi.mock("@/features/tours/hooks/useTours", () => ({
  useTourById: () => ({
    data: { boardingPoints: tourBoardingPoints },
    isError: false,
    refetch: vi.fn(),
    isRefetching: false,
  }),
}));

const BOOKING_ID = "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1";
const TOUR_ID = "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2";
const TITULAR_ID = "f3f3f3f3-f3f3-4f3f-8f3f-f3f3f3f3f3f3";
const COMPANION_ID = "f4f4f4f4-f4f4-4f4f-8f4f-f4f4f4f4f4f4";

const BANNER = "El saldo abonado y el enlace de acceso de la reserva pasarán a esta nueva persona.";
const INHERIT = /Aborda en el mismo punto que el titular/;

const traveler = (overrides: Record<string, unknown> = {}) => ({
  id: "f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5",
  fullName: "Laura Gómez",
  whatsappPhone: "+522289999999",
  whatsappCountry: "MX",
  email: "laura@correo.mx",
  emergencyContactName: "",
  emergencyContactPhone: "",
  emergencyContactCountry: null,
  birthDate: "1990-05-10",
  customFields: {},
  isEnrolledInTour: false,
  ...overrides,
});

function renderModal(
  role: PassengerRole,
  extra: Partial<React.ComponentProps<typeof TransferPassengerModal>> = {},
) {
  const isTitular = role === PASSENGER_ROLE.TITULAR;
  return render(
    <TransferPassengerModal
      open
      onOpenChange={() => {}}
      bookingId={BOOKING_ID}
      passengerId={isTitular ? TITULAR_ID : COMPANION_ID}
      role={role}
      currentName={isTitular ? "Titular Original" : "Acompañante Original"}
      currentWhatsapp={isTitular ? "+522281111111" : null}
      tourId={TOUR_ID}
      {...extra}
    />,
  );
}

const submitButton = () => screen.getByRole("button", { name: /Confirmar transferencia/ });
const whatsappInput = () => screen.getByLabelText(/^WhatsApp/);

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(submitButton()).toBeEnabled());
  await user.click(submitButton());
  await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
  return mutate.mock.calls[0]![0].data;
}

describe("TransferPassengerModal", () => {
  beforeEach(() => {
    mutate.mockReset();
    lookupTraveler.mockReset();
    lookupTraveler.mockResolvedValue(null);
    tourBoardingPoints = [];
  });

  it("acompañante nuevo: WhatsApp primero, busca en el directorio y envía role COMPANION", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    const textboxes = screen.getAllByRole("textbox");
    expect(textboxes[0]).toBe(whatsappInput());

    await user.type(whatsappInput(), "2289999999");
    await waitFor(() => expect(lookupTraveler).toHaveBeenCalledWith("+522289999999", TOUR_ID));
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    await user.type(screen.getByLabelText(/Correo electrónico/), "nueva@correo.mx");

    const data = await submit(user);
    expect(mutate.mock.calls[0]![0].bookingId).toBe(BOOKING_ID);
    expect(data).toMatchObject({
      passengerId: COMPANION_ID,
      role: PASSENGER_ROLE.COMPANION,
      fullName: "Persona Nueva",
      whatsapp: "+522289999999",
      whatsappCountry: "MX",
      email: "nueva@correo.mx",
      isMinor: false,
      inheritTitularBoardingPoint: true,
    });
    expect(data).not.toHaveProperty("boardingPointId");
  });

  it("acompañante menor sin celular: oculta el correo y envía sin WhatsApp ni email", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.click(screen.getByRole("button", { name: "Menor" }));
    expect(screen.queryByLabelText(/Correo electrónico/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("WhatsApp (opcional)")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Nombre completo *"), "Niña Nueva");

    const data = await submit(user);
    expect(data).toMatchObject({ role: PASSENGER_ROLE.COMPANION, isMinor: true });
    expect(data.whatsapp).toBeUndefined();
    expect(data.email).toBeUndefined();
    expect(lookupTraveler).not.toHaveBeenCalled();
  });

  it("titular: banner, «Menor» deshabilitado y envía role TITULAR sin correo si se deja vacío", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.TITULAR);

    expect(screen.getByText(BANNER)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: INHERIT })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menor" })).toBeDisabled();

    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    const data = await submit(user);
    expect(data).toMatchObject({
      passengerId: TITULAR_ID,
      role: PASSENGER_ROLE.TITULAR,
      whatsapp: "+522289999999",
      inheritTitularBoardingPoint: false,
    });
    expect(data.email).toBeUndefined();
  });

  it("titular con el mismo número: no busca y avisa que el enlace sigue funcionando", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.TITULAR);
    await user.type(whatsappInput(), "2281111111");
    expect(
      screen.getByText(
        "Es el mismo número actual: solo se actualizarán los datos y su enlace seguirá funcionando.",
      ),
    ).toBeInTheDocument();
    expect(lookupTraveler).not.toHaveBeenCalled();
  });

  it("adulto con correo mal escrito: avisa el formato y no envía", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);
    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    await user.type(screen.getByLabelText(/Correo electrónico/), "no-es-correo");
    await user.tab();
    expect(await screen.findByText("Correo electrónico inválido")).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("viajero adulto existente: carga sus datos y abre el contacto de emergencia", async () => {
    lookupTraveler.mockResolvedValue(
      traveler({ emergencyContactName: "Pedro Gómez", emergencyContactPhone: "+522287777777" }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    expect(await screen.findByText("Laura Gómez")).toBeInTheDocument();
    expect(screen.getByText(/Datos cargados de/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo *")).toHaveValue("Laura Gómez");
    expect(screen.getByLabelText("Nombre completo *")).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue("laura@correo.mx");
    expect(screen.getByRole("button", { name: /Contacto de emergencia/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByLabelText("Nombre del contacto")).toHaveValue("Pedro Gómez");
    expect(screen.getByLabelText("Teléfono de emergencia")).toHaveValue("2287777777");

    const data = await submit(user);
    expect(data).toMatchObject({
      fullName: "Laura Gómez",
      whatsapp: "+522289999999",
      emergencyContactName: "Pedro Gómez",
      emergencyContactPhone: "+522287777777",
    });
  });

  it("etiquetas: «WhatsApp *» en adulto y «WhatsApp (opcional)» en menor", async () => {
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);
    expect(screen.getByLabelText("WhatsApp *")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Menor" }));
    expect(screen.getByLabelText("WhatsApp (opcional)")).toBeInTheDocument();
  });

  it.each([
    ["vacío", ""],
    ["nulo", null],
  ])(
    "viajero encontrado con correo %s: el correo sigue editable y se envía",
    async (_label, email) => {
      lookupTraveler.mockResolvedValue(traveler({ email }));
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.COMPANION);

      await user.type(whatsappInput(), "2289999999");
      await screen.findByText(/Datos cargados de/);
      expect(screen.getByLabelText("Nombre completo *")).toHaveAttribute("readonly");
      const emailInput = screen.getByLabelText(/Correo electrónico/);
      expect(emailInput).not.toHaveAttribute("readonly");
      await user.type(emailInput, "laura@nuevo.mx");

      const data = await submit(user);
      expect(data.email).toBe("laura@nuevo.mx");
    },
  );

  it("viajero menor existente (acompañante): cambia a «Menor» por su fecha y oculta el correo", async () => {
    lookupTraveler.mockResolvedValue(
      traveler({ fullName: "Sofía Gómez", email: null, birthDate: "2015-03-01" }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    expect(await screen.findByText("Menor registrado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menor" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText(/Correo electrónico/)).not.toBeInTheDocument();

    const data = await submit(user);
    expect(data).toMatchObject({ isMinor: true, fullName: "Sofía Gómez" });
    expect(data.email).toBeUndefined();
  });

  it("titular con el WhatsApp de un menor registrado: avisa y bloquea el envío", async () => {
    lookupTraveler.mockResolvedValue(
      traveler({ fullName: "Sofía Gómez", birthDate: "2015-03-01" }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.TITULAR);

    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    expect(
      await screen.findByText(/Este número pertenece a un menor registrado \(Sofía Gómez\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adulto" })).toHaveAttribute("aria-pressed", "true");
    expect(submitButton()).toBeDisabled();
    await user.click(submitButton());
    expect(mutate).not.toHaveBeenCalled();
  });

  it("viajero ya inscrito en el tour: avisa y bloquea el envío", async () => {
    lookupTraveler.mockResolvedValue(traveler({ isEnrolledInTour: true }));
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    expect(await screen.findByText(/ya está registrado en este tour/)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("«Es otra persona»: limpia datos y WhatsApp, avisa y no vuelve a sobrescribir lo capturado", async () => {
    lookupTraveler.mockResolvedValue(
      traveler({ emergencyContactName: "Pedro Gómez", emergencyContactPhone: "+522287777777" }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    await user.click(await screen.findByRole("button", { name: OTHER_PERSON_BUTTON }));

    expect(screen.getByText(CLEARED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(/Datos cargados de/)).not.toBeInTheDocument();
    expect(whatsappInput()).toHaveValue("");
    expect(screen.getByLabelText("Nombre completo *")).toHaveValue("");
    expect(screen.getByLabelText("Nombre completo *")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue("");

    // Menor sin celular propio: se registra sin WhatsApp (la API lo crea como viajero nuevo).
    await user.click(screen.getByRole("button", { name: "Menor" }));
    await user.type(screen.getByLabelText("Nombre completo *"), "Niño Gómez");
    const data = await submit(user);
    expect(lookupTraveler).toHaveBeenCalledTimes(1);
    expect(data).toMatchObject({ fullName: "Niño Gómez", isMinor: true });
    expect(data.whatsapp).toBeUndefined();
    expect(data.emergencyContactName).toBeUndefined();
  });

  it("viajero adulto con fecha registrada: «Adulto» queda fijo y «Menor» se bloquea", async () => {
    lookupTraveler.mockResolvedValue(traveler());
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    expect(await screen.findByText("Según su fecha de nacimiento registrada.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adulto" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Menor" })).toBeDisabled();
  });

  it("viajero sin fecha de nacimiento: el tipo de pasajero sigue libre", async () => {
    lookupTraveler.mockResolvedValue(traveler({ birthDate: "" }));
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    await screen.findByText(/Datos cargados de/);
    expect(screen.getByRole("button", { name: "Menor" })).toBeEnabled();
  });

  it("al cambiar a un número sin registro se quitan los datos del viajero anterior", async () => {
    lookupTraveler.mockImplementation(async (phone: string) =>
      phone === "+522289999999"
        ? traveler({ emergencyContactName: "Pedro Gómez", emergencyContactPhone: "+522287777777" })
        : null,
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    await screen.findByText(/Datos cargados de/);
    await user.clear(whatsappInput());
    await user.type(whatsappInput(), "2285555555");
    await waitFor(() => expect(lookupTraveler).toHaveBeenCalledWith("+522285555555", TOUR_ID));

    expect(screen.queryByText(/Datos cargados de/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo *")).toHaveValue("");
    expect(screen.getByLabelText("Nombre completo *")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue("");
    expect(screen.getByRole("button", { name: /Contacto de emergencia/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("descarta la respuesta tardía de un número que ya se cambió", async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    lookupTraveler.mockImplementation((phone: string) =>
      phone === "+522289999999"
        ? new Promise((resolve) => {
            resolveFirst = resolve;
          })
        : Promise.resolve(null),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);

    await user.type(whatsappInput(), "2289999999");
    await waitFor(() => expect(lookupTraveler).toHaveBeenCalledWith("+522289999999", TOUR_ID));
    await user.clear(whatsappInput());
    await user.type(whatsappInput(), "2285555555");
    await waitFor(() => expect(lookupTraveler).toHaveBeenCalledWith("+522285555555", TOUR_ID));
    resolveFirst(traveler());

    await waitFor(() => expect(screen.queryByText(/Buscando/)).not.toBeInTheDocument());
    expect(screen.queryByText(/Datos cargados de/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo *")).toHaveValue("");
  });

  it("400 con issues de la API: marca el campo y lo explica en el modal", async () => {
    mutate.mockImplementation((_vars, options) =>
      options.onError({
        status: 400,
        message: "Bad Request",
        issues: [{ path: ["fullName"], message: "El nombre es demasiado largo" }],
      }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.COMPANION);
    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    await submit(user);
    expect(await screen.findAllByText("El nombre es demasiado largo")).toHaveLength(2);
    expect(screen.getByLabelText("Nombre completo *")).toHaveAttribute("aria-invalid", "true");
  });

  describe("punto de abordaje", () => {
    beforeEach(() => {
      tourBoardingPoints = [POINT_A, POINT_B];
    });

    it("acompañante que hereda: muestra el punto del titular y no envía boardingPointId", async () => {
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.COMPANION, {
        titularBoardingPoint: POINT_A.id,
        titularBoardingPointLabel: "Plaza Xalapa · 6:00 AM",
      });
      expect(screen.getByRole("checkbox", { name: INHERIT })).toBeChecked();
      expect(screen.getByText("Punto del titular: Plaza Xalapa · 6:00 AM")).toBeInTheDocument();
      expect(screen.queryByLabelText("Punto de abordaje *")).not.toBeInTheDocument();

      await user.type(whatsappInput(), "2289999999");
      await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
      const data = await submit(user);
      expect(data.inheritTitularBoardingPoint).toBe(true);
      expect(data).not.toHaveProperty("boardingPointId");
    });

    it("acompañante que no hereda: elige un punto obligatorio y se envía su id", async () => {
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.COMPANION);

      await user.click(screen.getByRole("checkbox", { name: INHERIT }));
      const select = screen.getByLabelText("Punto de abordaje *");
      expect(select).toHaveValue("");
      await user.type(whatsappInput(), "2289999999");
      await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
      await waitFor(() => expect(lookupTraveler).toHaveBeenCalled());
      expect(submitButton()).toBeDisabled();

      await user.selectOptions(select, POINT_B.id);
      const data = await submit(user);
      expect(data).toMatchObject({
        inheritTitularBoardingPoint: false,
        boardingPointId: POINT_B.id,
      });
    });

    it("acompañante que no hereda: preselecciona su punto actual", async () => {
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.COMPANION, { currentBoardingPoint: "Las Ánimas (06:30)" });
      await user.click(screen.getByRole("checkbox", { name: INHERIT }));
      expect(screen.getByLabelText("Punto de abordaje *")).toHaveValue(POINT_B.id);
    });

    it("titular: preselecciona su punto actual y envía el que elija", async () => {
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.TITULAR, { currentBoardingPoint: POINT_A.id });
      const select = screen.getByLabelText("Punto de abordaje *");
      expect(select).toHaveValue(POINT_A.id);
      expect(
        screen.getByText("Solo actualiza el punto de abordaje del titular."),
      ).toBeInTheDocument();

      await user.selectOptions(select, POINT_B.id);
      await user.type(whatsappInput(), "2289999999");
      await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
      const data = await submit(user);
      expect(data).toMatchObject({
        inheritTitularBoardingPoint: false,
        boardingPointId: POINT_B.id,
      });
    });

    it("tour sin puntos: no muestra selector ni casilla y nunca envía boardingPointId", async () => {
      tourBoardingPoints = [];
      const user = userEvent.setup();
      renderModal(PASSENGER_ROLE.TITULAR, { currentBoardingPoint: POINT_A.id });
      expect(screen.queryByLabelText("Punto de abordaje *")).not.toBeInTheDocument();

      await user.type(whatsappInput(), "2289999999");
      await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
      const data = await submit(user);
      expect(data).not.toHaveProperty("boardingPointId");
    });
  });

  it("400 con MINOR_HOLDER_ERROR de la API: lo explica dentro del modal", async () => {
    mutate.mockImplementation((_vars, options) =>
      options.onError({ status: 400, message: MINOR_HOLDER_ERROR }),
    );
    const user = userEvent.setup();
    renderModal(PASSENGER_ROLE.TITULAR);
    await user.type(whatsappInput(), "2289999999");
    await user.type(screen.getByLabelText("Nombre completo *"), "Persona Nueva");
    await submit(user);
    expect(await screen.findByText(TRANSFER_MINOR_HOLDER_MESSAGE)).toBeInTheDocument();
  });
});
