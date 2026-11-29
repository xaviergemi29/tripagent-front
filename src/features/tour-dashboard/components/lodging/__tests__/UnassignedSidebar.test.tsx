import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PASSENGERS } from "../../../utils/__tests__/lodging.fixtures";
import { UnassignedSidebar } from "../UnassignedSidebar";

const FREE_BEDS = [
  { roomId: "r2", slotIndex: 2, label: "Doble · 2 individuales #1 · Cama individual 2" },
];

function setup(overrides: Partial<React.ComponentProps<typeof UnassignedSidebar>> = {}) {
  const onAssign = vi.fn();
  const onAssignCouple = vi.fn();
  render(
    <UnassignedSidebar
      hotelName="Hotel Sierra"
      stayLabel="14 nov – 16 nov (2 noches)"
      passengers={PASSENGERS}
      freeBeds={FREE_BEDS}
      hasFreeMatrimonialBed
      onAssign={onAssign}
      onAssignCouple={onAssignCouple}
      {...overrides}
    />,
  );
  return { onAssign, onAssignCouple };
}

describe("UnassignedSidebar", () => {
  it("agrupa a la familia y deja al resto como individuales", () => {
    setup();
    expect(screen.getByText("Grupo · Familia Pérez")).toBeInTheDocument();
    expect(screen.getByText("Viajeros individuales")).toBeInTheDocument();
    expect(screen.getByLabelText("3 sin habitación")).toBeInTheDocument();
    expect(screen.getByText("Titular · Asiento 4A")).toBeInTheDocument();
    expect(screen.getByText("2 de 2 sin cama")).toBeInTheDocument();
    expect(screen.getByText("Datos del Establecimiento")).toBeInTheDocument();
    expect(screen.getByText("14 nov – 16 nov (2 noches)")).toBeInTheDocument();
  });

  it("asigna a la pareja a una cama matrimonial en una sola acción", async () => {
    const { onAssignCouple } = setup();
    await userEvent.click(
      screen.getByRole("button", { name: "Asignar pareja juntos a cama matrimonial" }),
    );
    expect(onAssignCouple).toHaveBeenCalledWith(["p1", "p2"]);
  });

  it("sin cama matrimonial libre no ofrece la acción de pareja", () => {
    setup({ hasFreeMatrimonialBed: false });
    expect(
      screen.queryByRole("button", { name: "Asignar pareja juntos a cama matrimonial" }),
    ).not.toBeInTheDocument();
  });

  it("asigna desde la lista de camas libres", async () => {
    const { onAssign } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Asignar a Marta Ruiz" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Doble · 2 individuales #1 · Cama individual 2" }),
    );
    expect(onAssign).toHaveBeenCalledWith(FREE_BEDS[0], "p3");
  });

  it("busca por nombre o grupo sin acentos", async () => {
    setup();
    const input = screen.getByLabelText("Buscar pasajero o grupo");
    await userEvent.type(input, "perez");
    const list = screen.getByRole("region", { name: "Pasajeros sin habitación" });
    expect(within(list).getByText("Ana Pérez")).toBeInTheDocument();
    expect(within(list).queryByText("Marta Ruiz")).not.toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, "zzz");
    expect(screen.getByText("Sin coincidencias.")).toBeInTheDocument();
  });

  it("en solo consulta no muestra acciones de asignar", () => {
    setup({ onAssign: undefined, onAssignCouple: undefined });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("sin pasajeros pendientes lo indica", () => {
    setup({ passengers: [] });
    expect(screen.getByText(/Todos los pasajeros tienen cama/)).toBeInTheDocument();
  });

  it("con parte del grupo ya acomodada, el resto sigue en su reserva con el conteo", () => {
    setup({
      passengers: PASSENGERS.filter((p) => p.bookingPassengerId !== "p1"),
      allPassengers: PASSENGERS,
    });
    expect(screen.getByText("Grupo · Familia Pérez")).toBeInTheDocument();
    expect(screen.getByText("1 de 2 sin cama")).toBeInTheDocument();
    expect(screen.getByText("Luis Pérez")).toBeInTheDocument();
    expect(screen.queryByText("Ana Pérez")).not.toBeInTheDocument();
  });

  it("titular primero dentro del grupo", () => {
    setup({ passengers: [PASSENGERS[1], PASSENGERS[0]], allPassengers: PASSENGERS });
    const group = screen.getByText("Grupo · Familia Pérez").closest("div")!.parentElement!;
    const names = within(group)
      .getAllByRole("listitem")
      .map((item) => item.querySelector("p")?.textContent);
    expect(names).toEqual(["Ana Pérez", "Luis Pérez"]);
  });
});
