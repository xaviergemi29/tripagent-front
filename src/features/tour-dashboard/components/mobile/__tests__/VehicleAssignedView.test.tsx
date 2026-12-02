import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PASSENGER_ROLE } from "@/shared/constants/domain.constants";
import { VehicleAssignedView } from "../VehicleAssignedView";

vi.mock("@/features/tour-dashboard/hooks/useTourSeats", () => ({
  useIsSavingSeat: () => false,
  useTourSeats: () => ({ data: [] }),
  useUpdateSeat: () => ({ mutate: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const vehicle = {
  id: "v1",
  name: "Sprinter 20",
  layoutMap: [
    [
      { type: "SEAT", label: "1", kind: "PASSENGER" },
      "AISLE",
      { type: "SEAT", label: "2", kind: "PASSENGER" },
    ],
  ],
  capacity: { total: 2, passenger: 2, staff: 0 },
} as never;

const PASSENGERS = [
  {
    id: "a1",
    fullName: "Ana Torres",
    bookingId: "ra",
    role: PASSENGER_ROLE.TITULAR,
    seatNumber: null,
    paxCount: 2,
  },
  {
    id: "a2",
    fullName: "Hugo Torres",
    bookingId: "ra",
    role: PASSENGER_ROLE.COMPANION,
    seatNumber: "2",
    paxCount: 1,
  },
];

/** Como `TourDashboardView`: la selección y el modo staff viven en el contenedor. */
function Harness() {
  const [selected, setSelected] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  return (
    <VehicleAssignedView
      tourId="t1"
      vehicle={vehicle}
      assignedSeatsCount={1}
      staffCapacity={1}
      allEligiblePassengers={PASSENGERS}
      pendingSeatPassengerId={selected}
      onSelectPassenger={(id) => {
        setSelected(id);
        if (id) setPicking(false);
      }}
      isPickingStaffSeat={picking}
      onPickingStaffSeatChange={(value) => {
        setPicking(value);
        if (value) setSelected(null);
      }}
    />
  );
}

describe("VehicleAssignedView (celular)", () => {
  it("resume las reservas pendientes y elige al pasajero desde la hoja inferior", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const summary = screen.getByRole("region", { name: "Pasajeros por reserva" });
    expect(within(summary).getByText("Faltan por acomodar: 1")).toBeInTheDocument();
    expect(within(summary).getByText("1/2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Elegir pasajero/ }));
    const sheet = await screen.findByRole("dialog");
    const group = within(sheet).getByRole("region", { name: "Reserva de Ana Torres" });
    expect(within(group).getByText("1 de 2 con asiento")).toBeInTheDocument();
    await user.click(within(group).getByRole("button", { name: "Asignar asiento a Ana Torres" }));

    // La hoja se cierra y la barra fija dice a quién se sienta.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Ana Torres");
    await user.click(screen.getByRole("button", { name: "Cancelar selección" }));
    expect(screen.queryByText("Toca un asiento libre en el croquis")).not.toBeInTheDocument();
  });

  it("'Asignar asiento a staff' entra al modo staff y quita la selección de pasajero", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const staff = screen.getByRole("region", { name: "Staff" });
    expect(within(staff).getByText("0 de 1")).toBeInTheDocument();
    await user.click(within(staff).getByRole("button", { name: "Asignar asiento a staff" }));
    expect(screen.getByText("Asiento para staff")).toBeInTheDocument();
    // Croquis en modo staff + selector de asientos libres de la lista.
    expect(screen.getAllByRole("button", { name: "Reservar asiento 1 para staff" })).toHaveLength(
      2,
    );
  });
});
