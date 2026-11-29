import { render, screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { TourRegistrationView } from "../TourRegistrationView";

// Datos y ayudas compartidas por las pruebas del registro paso a paso del Magic Link.

export type User = ReturnType<typeof userEvent.setup>;

/** Titular verificado sin datos guardados: solo llega su WhatsApp (lo acaba de confirmar). */
export const NEW_HOLDER_PREFILL = {
  fullName: "",
  whatsappPhone: "+522281234567",
  whatsappCountry: "MX",
  email: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  emergencyContactCountry: null,
  birthDate: "",
  boardingPoint: "",
};

/** Titular verificado con todo guardado: con un clic en "Siguiente" se llega a la revisión. */
export const COMPLETE_PREFILL = {
  fullName: "Ana Torres",
  whatsappPhone: "+522281234567",
  whatsappCountry: "MX",
  email: "ana@correo.mx",
  emergencyContactName: "Luis Torres",
  emergencyContactPhone: "+522281112222",
  emergencyContactCountry: "MX",
  birthDate: "1990-05-29",
  boardingPoint: "Plaza Xalapeña (06:00)",
};

type RegistrationProps = ComponentProps<typeof TourRegistrationView>;

export const renderRegistration = (overrides: Partial<RegistrationProps> = {}) =>
  render(
    <TourRegistrationView
      token="tok"
      boardingPoints={[{ id: "bp-1", location: "Plaza Xalapeña", time: "06:00" }]}
      tourInfo={{
        title: "Huasteca",
        departureDateTime: "2026-12-20",
        currency: "MXN",
        reservedSeats: 1,
        priceTotalPerPassenger: 1500,
      }}
      agencyName="Viajes Xalapa"
      agencyPolicies={null}
      agencyPrivacyNoticeUrl={null}
      prefillData={NEW_HOLDER_PREFILL}
      holderAccessToken="holder-token"
      onHolderSessionExpired={() => undefined}
      {...overrides}
    />,
  );

const byId = (id: string): HTMLSelectElement => {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLSelectElement)) throw new Error(`No existe el selector ${id}`);
  return element;
};

/** Elige día, mes y año en `BirthDateSelect` (`id` del selector del día). */
export async function selectBirthDate(user: User, id: string, date: string): Promise<void> {
  const [year, month, day] = date.split("-");
  await user.selectOptions(byId(`${id}-year`), year!);
  await user.selectOptions(byId(`${id}-month`), String(Number(month)));
  await user.selectOptions(byId(id), String(Number(day)));
}

export const TITULAR_BIRTH_ID = "titular-mainclient-birthdate";
export const companionBirthId = (index: number): string => `companion-${index}-birthdate`;

/** Llena lo que falta del titular nuevo (el WhatsApp ya viene confirmado). */
export async function fillNewTitular(
  user: User,
  { email = "ana@correo.mx", birthDate = "1990-05-29" } = {},
): Promise<void> {
  await user.type(screen.getByPlaceholderText("Nombre y Apellidos"), "Ana Torres");
  if (email) await user.type(screen.getByLabelText(/Correo electrónico/), email);
  await selectBirthDate(user, TITULAR_BIRTH_ID, birthDate);
  await user.click(screen.getByText("Plaza Xalapeña"));
  await user.type(screen.getByPlaceholderText("Nombre del familiar"), "Luis Torres");
  await user.type(screen.getByPlaceholderText("Teléfono"), "2281112222");
}

/** Espera el cuadro en el que el paso nuevo recibe el foco (si no, la siguiente tecla se pierde). */
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export async function clickNext(user: User): Promise<void> {
  await user.click(screen.getByRole("button", { name: /Siguiente/ }));
  await nextFrame();
}

export async function clickPrevious(user: User): Promise<void> {
  await user.click(screen.getByRole("button", { name: /Anterior/ }));
  await nextFrame();
}
export const submitButton = () => screen.getByRole("button", { name: /Completar Registro/ });
export const stepHeading = () => screen.getByRole("heading", { level: 2, name: /^Paso / });

export const privacyCheckbox = () =>
  screen.getByRole("checkbox", { name: /Declaro ser mayor de edad/, hidden: true });

/** Errores visibles del paso actual (los de pasos ocultos no cuentan). */
export const visibleErrors = () => screen.queryAllByRole("alert").map((alert) => alert.textContent);
