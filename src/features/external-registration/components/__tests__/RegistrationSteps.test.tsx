import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { describeRegisterError } from "../../hooks/useBookings";
import type { ApiError } from "@/lib/api-client";
import {
  COMPLETE_PREFILL,
  TITULAR_BIRTH_ID,
  clickNext,
  clickPrevious,
  companionBirthId,
  fillNewTitular,
  privacyCheckbox,
  renderRegistration,
  selectBirthDate,
  stepHeading,
  submitButton,
  visibleErrors,
  type User,
} from "./registration.fixtures";

// Registro del Magic Link paso a paso: una persona por pantalla, "Siguiente" valida solo el paso,
// revisión final con la casilla obligatoria y envío desde la barra inferior.

const refresh = vi.fn();
const createBooking = vi.fn<(variables: Record<string, unknown>) => Promise<object>>(
  async () => ({}),
);
const lookupTraveler = vi.fn<(phone: string) => Promise<object | null>>(async () => null);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../../hooks/useBookings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../hooks/useBookings")>()),
  useCreateBooking: () => ({ mutateAsync: createBooking, isPending: false }),
}));
vi.mock("../../hooks/usePublicTravelerLookup", () => ({
  usePublicTravelerLookup: () => ({ lookupTraveler }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const sentBooking = () =>
  (createBooking.mock.calls[0]![0] as { booking: Record<string, unknown> }).booking;

/** Acompañante en su paso: nombre, WhatsApp, correo opcional y fecha. */
async function fillCompanion(
  user: User,
  index: number,
  { name = "Eva Torres", phone = "2283334444", birthDate = "1992-08-15" } = {},
): Promise<void> {
  await user.type(screen.getByPlaceholderText("Ej. Lizeth Colorado"), name);
  if (phone) await user.type(screen.getByLabelText(`WhatsApp del acompañante ${index + 1}`), phone);
  await selectBirthDate(user, companionBirthId(index), birthDate);
}

beforeEach(() => {
  localStorage.clear();
  refresh.mockClear();
  createBooking.mockReset();
  createBooking.mockResolvedValue({});
  lookupTraveler.mockReset();
  lookupTraveler.mockResolvedValue(null);
  vi.mocked(toast.error).mockClear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Registro paso a paso: titular", () => {
  it("muestra 'Paso 1 de 2', el WhatsApp confirmado bloqueado y sin botón de envío", () => {
    renderRegistration();
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2: Tus datos (Titular)");
    const whatsapp = screen.getByLabelText("Teléfono de WhatsApp");
    expect(whatsapp).toBeDisabled();
    expect(whatsapp).toHaveValue("2281234567");
    expect(screen.getByText("Número confirmado")).toBeInTheDocument();
    // Tampoco se puede cambiar el país del número verificado.
    expect(screen.getAllByRole("button", { name: /País del teléfono/ })[0]).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Completar Registro/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Anterior/ })).not.toBeInTheDocument();
    // La barra inferior sigue con el total y el progreso.
    expect(screen.getByText("Total del viaje")).toBeInTheDocument();
    expect(screen.getAllByText("Paso 1 de 2").length).toBeGreaterThan(0);
  });

  it("'Siguiente' valida solo el paso: marca lo pendiente del titular y no avanza", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await clickNext(user);

    expect(await screen.findByText("El nombre completo es obligatorio")).toBeInTheDocument();
    expect(screen.getByText("La fecha de nacimiento es obligatoria")).toBeInTheDocument();
    expect(screen.getByText("Ingresa el teléfono de emergencia")).toBeInTheDocument();
    // La casilla de aceptación es del último paso: aún no se marca.
    expect(screen.queryByText(/marca la casilla de declaración/)).not.toBeInTheDocument();
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2");
    await waitFor(() => expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveFocus());
  });

  it("un contacto de emergencia igual al propio WhatsApp no deja avanzar", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await fillNewTitular(user);
    const emergency = screen.getByPlaceholderText("Teléfono");
    await user.clear(emergency);
    await user.type(emergency, "2281234567");
    expect(
      await screen.findByText("El contacto de emergencia debe ser un número distinto al tuyo"),
    ).toBeInTheDocument();
    await clickNext(user);
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2");
  });

  it("titular solo: llena, avanza a la revisión, acepta y envía con el token del titular", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await fillNewTitular(user);
    await clickNext(user);

    expect(stepHeading()).toHaveTextContent("Paso 2 de 2: Revisa y confirma");
    const people = screen.getByRole("list", { name: "Viajeros registrados" });
    expect(within(people).getByText("Ana Torres")).toBeInTheDocument();
    expect(within(people).getByText("Titular")).toBeInTheDocument();
    expect(within(people).getByText("Adulto")).toBeInTheDocument();
    expect(within(people).getByText("Plaza Xalapeña")).toBeInTheDocument();
    expect(within(people).getByText(/6:00 AM/)).toBeInTheDocument();
    expect(within(people).getByText("Contacto de emergencia")).toBeInTheDocument();
    expect(within(people).queryByText(/médic/i)).not.toBeInTheDocument();

    // Sin la casilla no se envía y se avisa dónde falta.
    await user.click(submitButton());
    expect(createBooking).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenLastCalledWith(
      "Revisa los campos marcados en rojo",
      expect.objectContaining({ description: "Pendiente en: Aviso de privacidad." }),
    );

    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    expect(createBooking.mock.calls[0]![0]).toMatchObject({ holderAccessToken: "holder-token" });
    expect(sentBooking()).toEqual({
      token: "tok",
      hasCompanions: false,
      companions: [],
      privacyNoticeAccepted: true,
      mainClient: {
        fullName: "Ana Torres",
        whatsappPhone: "+522281234567",
        whatsappCountry: "MX",
        email: "ana@correo.mx",
        birthDate: "1990-05-29",
        boardingPoint: "Plaza Xalapeña (06:00)",
        emergencyContactName: "Luis Torres",
        emergencyContactPhone: "+522281112222",
        emergencyContactCountry: "MX",
      },
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("titular con datos guardados: nombre, correo y fecha bloqueados; lo que falta, editable", () => {
    renderRegistration({ prefillData: { ...COMPLETE_PREFILL, email: "" } });
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Correo electrónico/)).toBeEnabled();
    expect(document.getElementById(TITULAR_BIRTH_ID)).toBeDisabled();
    expect(screen.getByText(/se conservarán y solo se completarán los que falten/)).toBeVisible();
  });

  it("un titular menor de 18 años no avanza", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await fillNewTitular(user, { birthDate: `${new Date().getFullYear() - 10}-01-15` });
    await clickNext(user);
    expect(
      await screen.findByText(/El titular de la reserva debe ser mayor de edad \(18 años o más\)/),
    ).toBeInTheDocument();
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2");
  });

  it("correo opcional: si se escribe, debe tener formato válido", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await fillNewTitular(user, { email: "ana@" });
    await clickNext(user);
    expect(await screen.findByText("Correo electrónico inválido")).toBeInTheDocument();
  });
});

describe("Registro paso a paso: acompañantes", () => {
  it("un acompañante por pantalla: 'Paso 2 de 3', Anterior conserva lo capturado y se envía", async () => {
    const user = userEvent.setup();
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    expect(stepHeading()).toHaveTextContent("Paso 1 de 3");
    await clickNext(user);

    expect(stepHeading()).toHaveTextContent("Paso 2 de 3: Acompañante 1");
    // El titular ya no se ve: una persona por pantalla.
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).not.toBeVisible();

    // "Siguiente" con el acompañante vacío: solo sus errores.
    await clickNext(user);
    expect(await screen.findByText("El nombre completo es obligatorio")).toBeInTheDocument();
    expect(screen.getByText("El WhatsApp es obligatorio para adultos")).toBeInTheDocument();
    expect(stepHeading()).toHaveTextContent("Paso 2 de 3");

    await fillCompanion(user, 0);
    await clickPrevious(user);
    expect(stepHeading()).toHaveTextContent("Paso 1 de 3");
    await clickNext(user);
    expect(screen.getByPlaceholderText("Ej. Lizeth Colorado")).toHaveValue("Eva Torres");
    await clickNext(user);

    expect(stepHeading()).toHaveTextContent("Paso 3 de 3: Revisa y confirma");
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    expect(sentBooking()).toMatchObject({
      hasCompanions: true,
      companions: [
        expect.objectContaining({
          fullName: "Eva Torres",
          whatsappPhone: "+522283334444",
          birthDate: "1992-08-15",
          // Atajo grupal marcado: punto y contacto del titular.
          boardingPoint: "Plaza Xalapeña (06:00)",
          emergencyContactName: "Luis Torres",
          emergencyContactPhone: "+522281112222",
        }),
      ],
    });
  });

  it("atajo grupal: desmarcado muestra punto y contacto propios; el encontrado por WhatsApp trae el suyo", async () => {
    const user = userEvent.setup();
    lookupTraveler.mockImplementation(async (phone) =>
      phone === "+522281422143"
        ? {
            fullName: "Eva Torres",
            email: "eva@correo.mx",
            emergencyContactName: "Marta Ruiz",
            emergencyContactPhone: "+522285556666",
            birthDate: "1992-08-15",
          }
        : null,
    );
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);

    const shortcut = screen.getByRole("checkbox", {
      name: "Usar el mismo punto de abordaje y contacto de emergencia del titular",
    });
    expect(shortcut).toBeChecked();
    expect(document.getElementById("companion-0-emergencyname")).toBeNull();

    await user.type(screen.getByLabelText("WhatsApp del acompañante 1"), "2281422143");
    await user.tab();
    await screen.findByText("Verificado");

    await user.click(shortcut);
    expect(document.getElementById("companion-0-emergencyname")).toHaveValue("Marta Ruiz");
    expect(screen.getByLabelText("Teléfono de emergencia del acompañante 1")).toHaveValue(
      "2285556666",
    );
    // El selector de punto propio (el del titular está en su paso, oculto).
    expect(screen.getByRole("radiogroup", { name: "Puntos de abordaje" })).toBeInTheDocument();

    await clickNext(user);
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    expect(sentBooking()).toMatchObject({
      companions: [
        expect.objectContaining({
          email: "eva@correo.mx",
          emergencyContactName: "Marta Ruiz",
          emergencyContactPhone: "+522285556666",
          boardingPoint: "Plaza Xalapeña (06:00)",
        }),
      ],
    });
  });

  it("atajo grupal sin acompañante encontrado: desmarcar deja el contacto vacío y sin errores", async () => {
    const user = userEvent.setup();
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await user.click(screen.getByRole("checkbox", { name: /Usar el mismo punto de abordaje/ }));
    expect(document.getElementById("companion-0-emergencyname")).toHaveValue("");
    expect(visibleErrors()).toEqual([]);
  });

  it("si el contacto del titular es el WhatsApp del acompañante, el error se ve con el atajo marcado", async () => {
    const user = userEvent.setup();
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await user.type(screen.getByLabelText("WhatsApp del acompañante 1"), "2281112222");
    await user.tab();
    expect(
      await screen.findByText(/debe ser distinto al WhatsApp del acompañante.*Desmarca la casilla/),
    ).toBeInTheDocument();
  });

  it("aviso de menores en la revisión con un acompañante Niño; un menor sin WhatsApp se registra", async () => {
    const user = userEvent.setup();
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await user.click(screen.getByRole("button", { name: /Niño/ }));
    // Con Niño el correo se oculta.
    expect(document.getElementById("companion-0-email")).toBeNull();
    await fillCompanion(user, 0, { name: "Leo Torres", phone: "", birthDate: "2018-03-02" });
    await clickNext(user);

    expect(screen.getByRole("note", { name: "Reserva con menor de edad" })).toHaveTextContent(
      "Art. 58, fracción X Ter, de la Ley General de Turismo",
    );
    const people = screen.getByRole("list", { name: "Viajeros registrados" });
    const companionCard = within(people).getByText("Leo Torres").closest("li")!;
    // Nombre completo como título; rol numerado y categoría como badges.
    expect(within(companionCard).getByText("Leo Torres").tagName).toBe("P");
    expect(within(companionCard).getByText("Acompañante 1")).toBeInTheDocument();
    expect(within(companionCard).getByText("Menor")).toBeInTheDocument();
    const titularCard = within(people).getByText("Ana Torres").closest("li")!;
    expect(within(titularCard).getByText("Titular")).toBeInTheDocument();
    expect(within(titularCard).getByText("Adulto")).toBeInTheDocument();
    // Sin WhatsApp capturado no se inventa el dato.
    expect(within(companionCard).queryByText("WhatsApp")).not.toBeInTheDocument();
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
  });

  it("añadir y quitar acompañantes ajusta los pasos; el siguiente no hereda 'Verificado'", async () => {
    const user = userEvent.setup();
    lookupTraveler.mockResolvedValue({
      fullName: "Eva Torres",
      email: "eva@correo.mx",
      birthDate: "1992-08-15",
    });
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 3 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await user.type(screen.getByLabelText("WhatsApp del acompañante 1"), "2281422143");
    await user.tab();
    await screen.findByText("Verificado");

    await user.click(screen.getByRole("button", { name: /Añadir otro acompañante/ }));
    expect(stepHeading()).toHaveTextContent("Paso 3 de 4: Acompañante 2");
    // Con 3 lugares apartados no caben más acompañantes.
    expect(
      screen.queryByRole("button", { name: /Añadir otro acompañante/ }),
    ).not.toBeInTheDocument();

    await clickPrevious(user);
    await user.click(screen.getByRole("button", { name: "Quitar al acompañante 1" }));
    expect(stepHeading()).toHaveTextContent("Paso 1 de 3");
    await clickNext(user);
    expect(stepHeading()).toHaveTextContent("Paso 2 de 3: Acompañante 1");
    expect(screen.queryByText("Verificado")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Ej. Lizeth Colorado")).toHaveValue("");
    expect(screen.getByPlaceholderText("Ej. Lizeth Colorado")).toBeEnabled();
  });

  it("'Viajo solo' con varios lugares envía solo al titular", async () => {
    const user = userEvent.setup();
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 3 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await user.click(screen.getByText("Viajo solo"));
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2");
    await clickNext(user);
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    expect(sentBooking()).toMatchObject({ hasCompanions: false, companions: [] });
    expect(screen.getByText("(3 viajeros)")).toBeInTheDocument();
  });

  it("'Editar' en la revisión lleva al paso de esa persona", async () => {
    const user = userEvent.setup();
    renderRegistration({ prefillData: COMPLETE_PREFILL });
    await clickNext(user);
    await user.click(screen.getByRole("button", { name: "Editar tus datos" }));
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2: Tus datos (Titular)");
  });
});

describe("Registro paso a paso: respuesta de la API", () => {
  it("un 409 (ya registrado) borra el borrador y recarga la página", async () => {
    const user = userEvent.setup();
    createBooking.mockRejectedValueOnce({ status: 409, message: "Ya registrada" });
    renderRegistration({ prefillData: COMPLETE_PREFILL });
    await clickNext(user);
    await user.click(privacyCheckbox());
    expect(localStorage.getItem("tripagent_registration_draft_tok")).not.toBeNull();
    await user.click(submitButton());
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem("tripagent_registration_draft_tok")).toBeNull();
  });

  it("401 HOLDER_TOKEN_INVALID: pide volver a verificar y conserva el borrador", async () => {
    const user = userEvent.setup();
    const onHolderSessionExpired = vi.fn();
    createBooking.mockRejectedValueOnce({
      status: 401,
      code: "HOLDER_TOKEN_INVALID",
      message: "Tu sesión de verificación expiró.",
    });
    renderRegistration({ prefillData: COMPLETE_PREFILL, onHolderSessionExpired });
    await clickNext(user);
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(onHolderSessionExpired).toHaveBeenCalledTimes(1));
    expect(refresh).not.toHaveBeenCalled();
    expect(localStorage.getItem("tripagent_registration_draft_tok")).not.toBeNull();
  });

  it("403 HOLDER_PHONE_MISMATCH: se trata como sesión vencida (vuelve a la verificación)", async () => {
    const user = userEvent.setup();
    const onHolderSessionExpired = vi.fn();
    createBooking.mockRejectedValueOnce({
      status: 403,
      code: "HOLDER_PHONE_MISMATCH",
      message: "El WhatsApp del titular no coincide con el verificado.",
    });
    renderRegistration({ prefillData: COMPLETE_PREFILL, onHolderSessionExpired });
    await clickNext(user);
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(onHolderSessionExpired).toHaveBeenCalledTimes(1));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("400 con issues: marca el campo del acompañante 2, salta a su paso y avisa en español", async () => {
    const user = userEvent.setup();
    createBooking.mockRejectedValueOnce({
      status: 400,
      code: "FST_ERR_VALIDATION",
      message: "Hay datos con formato inválido",
      issues: [
        { path: ["companions", 1, "whatsappPhone"], message: "El WhatsApp no es válido" },
        { path: ["token"], message: "Token inválido" },
      ],
    });
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 3 },
    });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await fillCompanion(user, 0);
    await user.click(screen.getByRole("button", { name: /Añadir otro acompañante/ }));
    await user.type(screen.getAllByPlaceholderText("Ej. Lizeth Colorado")[1]!, "Mia Torres");
    await user.type(screen.getByLabelText("WhatsApp del acompañante 2"), "2283335555");
    await selectBirthDate(user, companionBirthId(1), "1994-01-10");
    await clickNext(user);
    await user.click(privacyCheckbox());
    expect(stepHeading()).toHaveTextContent("Paso 4 de 4: Revisa y confirma");

    await user.click(submitButton());
    await waitFor(() => expect(stepHeading()).toHaveTextContent("Paso 3 de 4: Acompañante 2"));
    expect(await screen.findByText("El WhatsApp no es válido")).toBeVisible();
    expect(refresh).not.toHaveBeenCalled();

    // El error del servidor se limpia al editar el campo.
    await user.type(screen.getByLabelText("WhatsApp del acompañante 2"), "1");
    await waitFor(() =>
      expect(screen.queryByText("El WhatsApp no es válido")).not.toBeInTheDocument(),
    );
  });

  it("400 sin issues (o con paths sin campo): no marca ningún campo ni cambia de paso", async () => {
    const user = userEvent.setup();
    createBooking.mockRejectedValueOnce({
      status: 400,
      code: "FST_ERR_VALIDATION",
      message: "Hay datos con formato inválido",
      issues: [],
    });
    renderRegistration({ prefillData: COMPLETE_PREFILL });
    await clickNext(user);
    await user.click(privacyCheckbox());
    await user.click(submitButton());
    await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    expect(stepHeading()).toHaveTextContent("Paso 2 de 2: Revisa y confirma");
    expect(visibleErrors()).toEqual([]);
  });

  it("describeRegisterError no muestra el texto técnico de una validación fallida", () => {
    const validation: ApiError = {
      status: 400,
      code: "FST_ERR_VALIDATION",
      message: "Invalid input: expected string, received undefined",
    };
    expect(describeRegisterError(validation)).not.toMatch(/Invalid input/);
    expect(describeRegisterError({ status: 409, message: "Ya registrado" })).toBe("Ya registrado");
  });

  it("describeRegisterError usa los issues en español: el primero con su persona y cuántos más", () => {
    const base = { status: 400, code: "FST_ERR_VALIDATION", message: "Resumen" };
    expect(
      describeRegisterError({
        ...base,
        issues: [{ path: ["companions", 1, "whatsappPhone"], message: "El WhatsApp no es válido" }],
      }),
    ).toBe("Acompañante 2: El WhatsApp no es válido");
    expect(
      describeRegisterError({
        ...base,
        issues: [
          { path: ["mainClient", "emergencyContactPhone"], message: "Teléfono inválido" },
          { path: ["token"], message: "Token inválido" },
          { path: ["hasCompanions"], message: "Dato inválido" },
        ],
      }),
    ).toBe("Titular: Teléfono inválido (y 2 errores más)");
    // Sin issues: aviso genérico.
    expect(describeRegisterError({ ...base, issues: [] })).toMatch(/no cumple el formato/);
  });
});
