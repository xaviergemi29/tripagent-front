import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { StaffAllocationsConflict } from "@/lib/staff-allocations";
import { ReleaseStaffSeatsDialog } from "../ReleaseStaffSeatsDialog";

function setup(allocations: StaffAllocationsConflict) {
  const onConfirm = vi.fn();
  render(
    <ReleaseStaffSeatsDialog
      isOpen
      onClose={vi.fn()}
      onConfirm={onConfirm}
      isSaving={false}
      allocations={allocations}
    />,
  );
  return { onConfirm, confirm: () => screen.getByRole("button", { name: /Liberar y guardar/ }) };
}

const seat = (label: string) => screen.getByRole("checkbox", { name: `Asiento ${label}` });
const bed = (hotel: string, text: string) =>
  screen.getByRole("checkbox", { name: `${hotel}: ${text}` });

const seatsOnly = (assigned: number, required: number, labels: string[]) => ({
  requestedStaffCapacity: assigned - required,
  seats: { assignedCount: assigned, requiredCount: required, releasableSeatLabels: labels },
  hotels: [],
});

const hotel = (id: string, name: string, assigned: number, required: number, count: number) => ({
  hotelId: id,
  hotelName: name,
  assignedCount: assigned,
  requiredCount: required,
  beds: Array.from({ length: count }, (_, i) => ({
    roomId: `${id}-r`,
    slotIndex: i + 1,
    roomLabel: "Hab. 101",
    bedLabel: `Cama ${i + 1}`,
  })),
});

describe("ReleaseStaffSeatsDialog: solo asientos", () => {
  it("un asiento por liberar: selección única que se reemplaza y textos en singular", async () => {
    const user = userEvent.setup();
    const { confirm, onConfirm } = setup(seatsOnly(3, 1, ["4", "7", "9"]));
    expect(screen.getByText("Libera asientos de staff")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Tienes 3 asientos asignados al staff en el croquis del vehículo y quieres bajar el cupo a 2. Elige 1 asiento para liberarlo aquí mismo y guardar los cambios.",
    );
    expect(screen.getByText("Croquis del vehículo · Elige 1 asiento")).toBeInTheDocument();
    expect(
      screen.getByText("Los asientos que liberes quedarán disponibles para pasajeros."),
    ).toBeInTheDocument();
    expect(screen.getByText("Elige 1 asiento para continuar.")).toBeInTheDocument();
    expect(confirm()).toBeDisabled();

    await user.click(seat("4"));
    expect(screen.getByText("Se liberará el asiento 4.")).toBeInTheDocument();
    await user.click(seat("9"));
    expect(seat("4")).not.toBeChecked();
    expect(seat("9")).toBeChecked();
    expect(screen.getByText("Se liberará el asiento 9.")).toBeInTheDocument();

    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({ seatLabels: ["9"], lodgingSlots: [] });
  });

  it("varios asientos: tope exacto, bloquea los demás y ordena de forma natural", async () => {
    const user = userEvent.setup();
    const { confirm, onConfirm } = setup(seatsOnly(4, 2, ["10", "4", "1", "7"]));
    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual([
      "Asiento 1",
      "Asiento 4",
      "Asiento 7",
      "Asiento 10",
    ]);
    expect(screen.getByText("Elige 2 asientos para continuar.")).toBeInTheDocument();

    await user.click(seat("4"));
    expect(screen.getByText("Falta elegir 1 asiento más.")).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
    await user.click(seat("1"));
    expect(screen.getByText("Se liberarán 2 asientos: 1, 4.")).toBeInTheDocument();
    expect(confirm()).toBeEnabled();
    expect(seat("7")).toBeDisabled();
    expect(seat("10")).toBeDisabled();
    await user.click(seat("4"));
    expect(seat("7")).toBeEnabled();
    expect(confirm()).toBeDisabled();
    await user.click(seat("10"));
    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({ seatLabels: ["1", "10"], lodgingSlots: [] });
  });

  it("con 3 o más por elegir pluraliza 'Faltan elegir N asientos más.'", async () => {
    const user = userEvent.setup();
    setup(seatsOnly(4, 3, ["1", "2", "3", "4"]));
    await user.click(seat("1"));
    expect(screen.getByText("Faltan elegir 2 asientos más.")).toBeInTheDocument();
  });
});

describe("ReleaseStaffSeatsDialog: camas de hotel", () => {
  it("un hotel, una cama: título, descripción y estado sin mencionar el croquis", async () => {
    const user = userEvent.setup();
    const { confirm, onConfirm } = setup({
      requestedStaffCapacity: 1,
      seats: null,
      hotels: [hotel("h1", "Hotel Xalapa", 2, 1, 2)],
    });
    expect(screen.getByText("Libera camas de staff")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Tienes 2 camas asignadas al staff en Hotel Xalapa y quieres bajar el cupo a 1. Elige 1 cama para liberarla aquí mismo y guardar los cambios.",
    );
    expect(screen.queryByText(/Croquis del vehículo/)).not.toBeInTheDocument();
    expect(screen.getByText("Hotel Xalapa · Elige 1 cama")).toBeInTheDocument();
    expect(screen.getByText("Hab. 101 · Cama 1")).toBeInTheDocument();
    expect(confirm()).toBeDisabled();

    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 1"));
    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 2"));
    expect(screen.getByText("Se liberará 1 cama en Hotel Xalapa.")).toBeInTheDocument();
    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({
      seatLabels: [],
      lodgingSlots: [{ roomId: "h1-r", slotIndex: 2 }],
    });
  });

  it("varias camas en un hotel: tope exacto y plural", async () => {
    const user = userEvent.setup();
    const { confirm } = setup({
      requestedStaffCapacity: 1,
      seats: null,
      hotels: [hotel("h1", "Hotel Xalapa", 4, 3, 4)],
    });
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Tienes 4 camas asignadas al staff en Hotel Xalapa y quieres bajar el cupo a 1. Elige 3 camas para liberarlas aquí mismo",
    );
    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 1"));
    expect(screen.getByText("Faltan elegir 2 camas más.")).toBeInTheDocument();
    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 2"));
    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 3"));
    expect(screen.getByText("Se liberarán 3 camas en Hotel Xalapa.")).toBeInTheDocument();
    expect(bed("Hotel Xalapa", "Hab. 101 · Cama 4")).toBeDisabled();
    expect(confirm()).toBeEnabled();
  });

  it("asientos y varios hoteles: bloques independientes y el botón espera a todos", async () => {
    const user = userEvent.setup();
    const { confirm, onConfirm } = setup({
      requestedStaffCapacity: 1,
      seats: { assignedCount: 2, requiredCount: 1, releasableSeatLabels: ["1", "4"] },
      hotels: [hotel("h1", "Hotel Xalapa", 2, 1, 2), hotel("h2", "Hotel Mar", 3, 2, 3)],
    });
    expect(screen.getByText("Libera lugares de staff")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Quieres bajar el cupo de staff a 1, pero hay lugares asignados que superan ese límite.",
    );
    // El bloque de asientos va antes que los hoteles.
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([
      "Croquis del vehículo · Elige 1 asiento",
      "Hotel Xalapa · Elige 1 cama",
      "Hotel Mar · Elige 2 camas",
    ]);

    await user.click(seat("4"));
    await user.click(bed("Hotel Xalapa", "Hab. 101 · Cama 1"));
    await user.click(bed("Hotel Mar", "Hab. 101 · Cama 1"));
    expect(confirm()).toBeDisabled();
    await user.click(bed("Hotel Mar", "Hab. 101 · Cama 3"));
    // Tope de Hotel Mar alcanzado; Hotel Xalapa no se ve afectado.
    expect(bed("Hotel Mar", "Hab. 101 · Cama 2")).toBeDisabled();
    expect(confirm()).toBeEnabled();

    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({
      seatLabels: ["4"],
      lodgingSlots: [
        { roomId: "h1-r", slotIndex: 1 },
        { roomId: "h2-r", slotIndex: 1 },
        { roomId: "h2-r", slotIndex: 3 },
      ],
    });
  });
});
