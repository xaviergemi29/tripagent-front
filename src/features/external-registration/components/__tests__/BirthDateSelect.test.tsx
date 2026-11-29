import { render, screen } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BirthDateSelect } from "../BirthDateSelect";
import {
  TITULAR_BIRTH_ID,
  clickNext,
  renderRegistration,
  selectBirthDate,
} from "./registration.fixtures";

// Fecha de nacimiento con tres selectores (Día / Mes / Año): solo fechas reales, compone
// `YYYY-MM-DD` y el schema rechaza fechas futuras y titulares menores de edad.

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../hooks/useBookings", () => ({
  useCreateBooking: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("../../hooks/usePublicTravelerLookup", () => ({
  usePublicTravelerLookup: () => ({ lookupTraveler: vi.fn() }),
}));

/** Controlado como lo deja `Controller`: el valor entregado vuelve como `value`. */
function ControlledDate({
  initial,
  onChange,
}: {
  initial: string;
  onChange: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <BirthDateSelect
      id="bd"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const dayOptions = () =>
  Array.from((document.getElementById("bd") as HTMLSelectElement).options)
    .map((option) => option.value)
    .filter(Boolean);

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("BirthDateSelect", () => {
  it("compone YYYY-MM-DD solo cuando están las tres partes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledDate initial="" onChange={onChange} />);

    await user.selectOptions(screen.getByLabelText("Año"), "1990");
    expect(onChange).toHaveBeenLastCalledWith("");
    await user.selectOptions(screen.getByLabelText("Mes"), "5");
    await user.selectOptions(screen.getByLabelText("Día"), "9");
    expect(onChange).toHaveBeenLastCalledWith("1990-05-09");
    // Etiquetas permanentes y meses con nombre.
    expect(screen.getByRole("option", { name: "Mayo" })).toBeInTheDocument();
  });

  it("bisiestos: febrero de 2024 tiene 29 días y el de 2023, 28 (el 29 se descarta)", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledDate initial="2024-02-29" onChange={onChange} />);
    expect(dayOptions()).toHaveLength(29);

    await user.selectOptions(screen.getByLabelText("Año"), "2023");
    expect(dayOptions()).toHaveLength(28);
    expect(screen.getByLabelText("Día")).toHaveValue("");
    expect(onChange).toHaveBeenLastCalledWith("");

    await user.selectOptions(screen.getByLabelText("Mes"), "4");
    expect(dayOptions()).toHaveLength(30);
  });

  it("toma un valor que llega del formulario (borrador o búsqueda) y se puede bloquear", () => {
    const { rerender } = render(<BirthDateSelect id="bd" value="" onChange={vi.fn()} />);
    rerender(<BirthDateSelect id="bd" value="1985-12-03" onChange={vi.fn()} disabled />);
    expect(screen.getByLabelText("Día")).toHaveValue("3");
    expect(screen.getByLabelText("Mes")).toHaveValue("12");
    expect(screen.getByLabelText("Año")).toHaveValue("1985");
    expect(screen.getByLabelText("Año")).toBeDisabled();
  });

  it("solo la fecha del titular sugiere el autocompletado del navegador", () => {
    const { unmount } = render(
      <BirthDateSelect id="bd" value="" onChange={vi.fn()} isOwnBirthDate />,
    );
    expect(screen.getByLabelText("Año")).toHaveAttribute("autocomplete", "bday-year");
    unmount();
    render(<BirthDateSelect id="bd" value="" onChange={vi.fn()} />);
    expect(screen.getByLabelText("Año")).toHaveAttribute("autocomplete", "off");
  });
});

describe("BirthDateSelect en el registro", () => {
  it("una fecha futura se rechaza", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await selectBirthDate(user, TITULAR_BIRTH_ID, `${new Date().getFullYear()}-12-31`);
    expect(
      await screen.findByText("La fecha de nacimiento no puede ser futura"),
    ).toBeInTheDocument();
  });

  it("titular menor de 18 años: error que bloquea el paso", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await selectBirthDate(user, TITULAR_BIRTH_ID, `${new Date().getFullYear() - 12}-06-15`);
    expect(await screen.findByText(/debe ser mayor de edad \(18 años o más\)/)).toBeInTheDocument();
    await clickNext(user);
    expect(screen.getByRole("heading", { level: 2, name: /^Paso 1 de 2/ })).toBeInTheDocument();
  });
});
