import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMPLETE_PREFILL,
  TITULAR_BIRTH_ID,
  clickNext,
  companionBirthId,
  fillNewTitular,
  privacyCheckbox,
  renderRegistration,
  selectBirthDate,
  stepHeading,
} from "./registration.fixtures";

// Borrador automático del registro: lo capturado se guarda en el navegador y se recupera al volver
// (p. ej., después de salir a WhatsApp a preguntar un dato), incluido el paso en el que iba.

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../hooks/useBookings", () => ({
  useCreateBooking: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("../../hooks/usePublicTravelerLookup", () => ({
  usePublicTravelerLookup: () => ({ lookupTraveler: vi.fn(async () => null) }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const DRAFT_KEY = "tripagent_registration_draft_tok";
const TWO_SEATS = { title: "Huasteca", departureDateTime: "2026-12-20", reservedSeats: 2 };

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Borrador del registro", () => {
  it("se guarda al escribir y se restaura al volver, sin la casilla de aceptación", async () => {
    const user = userEvent.setup();
    const first = renderRegistration();
    await fillNewTitular(user);
    await clickNext(user);
    await user.click(privacyCheckbox());
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain("Luis Torres"));
    first.unmount();

    renderRegistration();
    // Regresa al paso en el que iba, con lo capturado.
    expect(stepHeading()).toHaveTextContent("Paso 2 de 2: Revisa y confirma");
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("Ana Torres");
    expect(screen.getByPlaceholderText("Nombre del familiar")).toHaveValue("Luis Torres");
    expect(document.getElementById(TITULAR_BIRTH_ID)).toHaveValue("29");
    // La aceptación siempre se vuelve a dar.
    expect(privacyCheckbox()).not.toBeChecked();
    // El WhatsApp sigue siendo el verificado, aunque el borrador dijera otra cosa.
    expect(screen.getByLabelText("Teléfono de WhatsApp")).toHaveValue("2281234567");
  });

  it("los datos guardados del titular mandan sobre el borrador", () => {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        step: 0,
        values: {
          mainClient: { fullName: "Otro Nombre", birthDate: "2000-01-01", email: "x@y.mx" },
          hasCompanions: false,
          companions: [],
        },
      }),
    );
    renderRegistration({ prefillData: COMPLETE_PREFILL });
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("Ana Torres");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue("ana@correo.mx");
  });

  it("un acompañante con punto y contacto propios se restaura con el atajo desmarcado", async () => {
    const user = userEvent.setup();
    const first = renderRegistration({ prefillData: COMPLETE_PREFILL, tourInfo: TWO_SEATS });
    await user.click(screen.getByText("Viajo acompañado"));
    await clickNext(user);
    await user.type(screen.getByPlaceholderText("Ej. Lizeth Colorado"), "Eva Torres");
    await user.type(screen.getByLabelText("WhatsApp del acompañante 1"), "2283334444");
    await selectBirthDate(user, companionBirthId(0), "1992-08-15");
    await user.click(screen.getByRole("checkbox", { name: /Usar el mismo punto de abordaje/ }));
    await user.type(document.getElementById("companion-0-emergencyname")!, "Marta Ruiz");
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain("Marta Ruiz"));
    first.unmount();

    renderRegistration({ prefillData: COMPLETE_PREFILL, tourInfo: TWO_SEATS });
    expect(stepHeading()).toHaveTextContent("Paso 2 de 3: Acompañante 1");
    expect(screen.getByPlaceholderText("Ej. Lizeth Colorado")).toHaveValue("Eva Torres");
    expect(
      screen.getByRole("checkbox", { name: /Usar el mismo punto de abordaje/ }),
    ).not.toBeChecked();
    expect(document.getElementById("companion-0-emergencyname")).toHaveValue("Marta Ruiz");
  });

  it("un borrador dañado o vencido se ignora", () => {
    localStorage.setItem(DRAFT_KEY, "{dañado");
    const { unmount } = renderRegistration();
    expect(stepHeading()).toHaveTextContent("Paso 1 de 2");
    unmount();

    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
        expiresAt: Date.now() - 1000,
        step: 1,
        values: { mainClient: { fullName: "Viejo" }, hasCompanions: false, companions: [] },
      }),
    );
    renderRegistration();
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("");
  });

  const companionDraft = (name: string) => ({
    fullName: name,
    whatsappPhone: "",
    email: "",
    birthDate: "1992-08-15",
    emergencyContactName: "Luis Torres",
    emergencyContactPhone: "2281112222",
    emergencyContactCountry: "MX",
    boardingPoint: "Plaza Xalapeña (06:00)",
    passengerType: "CHILD",
  });
  const storeDraft = (companions: object[], mainClient: object = {}) =>
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        step: 0,
        values: { mainClient, hasCompanions: companions.length > 0, companions },
      }),
    );

  it("si la agencia liberó lugares, los acompañantes sobrantes del borrador se recortan", () => {
    storeDraft([companionDraft("Leo Torres"), companionDraft("Mia Torres")]);
    renderRegistration({ prefillData: COMPLETE_PREFILL, tourInfo: TWO_SEATS });
    expect(stepHeading()).toHaveTextContent("Paso 1 de 3");
    expect(screen.getByDisplayValue("Leo Torres")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Mia Torres")).not.toBeInTheDocument();
  });

  it("si la agencia agregó lugares, se conserva lo capturado y los nuevos empiezan vacíos", async () => {
    const user = userEvent.setup();
    storeDraft([companionDraft("Leo Torres")]);
    renderRegistration({
      prefillData: COMPLETE_PREFILL,
      tourInfo: { ...TWO_SEATS, reservedSeats: 3 },
    });
    await clickNext(user);
    expect(screen.getByPlaceholderText("Ej. Lizeth Colorado")).toHaveValue("Leo Torres");
    await user.click(screen.getByRole("button", { name: /Añadir otro acompañante/ }));
    expect(stepHeading()).toHaveTextContent("Paso 3 de 4: Acompañante 2");
    expect(document.getElementById("companion-1-fullname")).toHaveValue("");
  });

  it("los campos bloqueados del backend no se sobrescriben con el borrador", () => {
    storeDraft([], {
      fullName: "Otro Nombre",
      whatsappPhone: "2125551234",
      whatsappCountry: "US",
      birthDate: "2001-02-03",
      email: "otro@correo.mx",
    });
    renderRegistration({ prefillData: COMPLETE_PREFILL });
    expect(screen.getByLabelText("Teléfono de WhatsApp")).toHaveValue("2281234567");
    expect(screen.getAllByRole("button", { name: /País del teléfono/ })[0]).toHaveAccessibleName(
      /México/,
    );
    expect(screen.getByPlaceholderText("Nombre y Apellidos")).toHaveValue("Ana Torres");
    expect(document.getElementById(TITULAR_BIRTH_ID)).toHaveValue("29");
    expect(document.getElementById(`${TITULAR_BIRTH_ID}-year`)).toHaveValue("1990");
  });

  it("avisa que el avance se guarda solo en este navegador por 7 días", () => {
    renderRegistration();
    expect(
      screen.getByText(/Tu avance se guarda solo en este navegador o celular por 7 días/),
    ).toBeVisible();
  });
});
