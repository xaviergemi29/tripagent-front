import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PASSENGER_ROLE } from "@/shared/constants/domain.constants";
import type { FlattenedPassenger } from "../../../schemas/tour-dashboard.schema";
import { groupSeatPassengers } from "../../../utils/booking-group.util";
import { getStaffSeatSummary } from "../../../utils/staff-seats.util";
import { SeatPassengersPanel } from "../SeatPassengersPanel";
import { StaffSeatsSection } from "../StaffSeatsSection";
import { SeatMapCanvas } from "../SeatMapCanvas";

type Seat = {
  seatLabel: string;
  status: string;
  passenger: null | { id: string; fullName: string };
};
let seats: Seat[] = [];
const updateSeat = vi.fn();
vi.mock("@/features/tour-dashboard/hooks/useTourSeats", () => ({
  useIsSavingSeat: () => false,
  useTourSeats: () => ({ data: seats }),
  useUpdateSeat: () => ({ mutate: updateSeat }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const pax = (
  id: string,
  fullName: string,
  bookingId: string,
  role: FlattenedPassenger["role"],
  seatNumber: string | null = null,
): FlattenedPassenger => ({ id, fullName, bookingId, role, seatNumber, paxCount: 1 });

// Orden del dashboard: Bruno (completo) antes que Ana (pendiente); en Ana el acompañante llega primero.
const PASSENGERS = [
  pax("b1", "Bruno Díaz", "rb", PASSENGER_ROLE.TITULAR, "3"),
  pax("a2", "Hugo Torres", "ra", PASSENGER_ROLE.COMPANION, "5"),
  pax("a1", "Ana Torres", "ra", PASSENGER_ROLE.TITULAR),
  pax("a3", "Eva Torres", "ra", PASSENGER_ROLE.COMPANION),
];

const seatCell = (label: string) => ({ type: "SEAT", label, kind: "PASSENGER" }) as const;
const layoutMap = [
  [seatCell("1"), "AISLE", seatCell("2")],
  [seatCell("3"), "AISLE", seatCell("4")],
  [seatCell("5"), "AISLE", seatCell("6")],
];

beforeEach(() => {
  seats = [];
  updateSeat.mockClear();
});

describe("groupSeatPassengers", () => {
  it("agrupa por reserva, titular primero, pendientes antes que completas", () => {
    const groups = groupSeatPassengers(PASSENGERS);
    expect(groups.map((g) => g.holderName)).toEqual(["Ana Torres", "Bruno Díaz"]);
    expect(groups[0].passengers.map((p) => p.fullName)).toEqual([
      "Ana Torres",
      "Hugo Torres",
      "Eva Torres",
    ]);
    expect(groups[0].seatedCount).toBe(1);
    expect(groups[1].seatedCount).toBe(1);
  });
});

describe("SeatPassengersPanel", () => {
  it("muestra cada reserva con conteo, progreso y estado por pasajero", async () => {
    const onSelect = vi.fn();
    render(
      <SeatPassengersPanel
        passengers={PASSENGERS}
        selectedPassengerId={null}
        onSelectPassenger={onSelect}
      />,
    );
    expect(screen.getByLabelText("Faltan por acomodar: 2")).toBeInTheDocument();
    const ana = screen.getByRole("region", { name: "Reserva de Ana Torres" });
    expect(within(ana).getByText(/3 viajeros/)).toBeInTheDocument();
    expect(within(ana).getByText("1 de 3 con asiento")).toBeInTheDocument();
    expect(within(ana).getByText("Asiento 5")).toBeInTheDocument();
    expect(within(ana).getAllByText("Sin asiento")).toHaveLength(2);

    await userEvent.click(
      within(ana).getByRole("button", { name: "Asignar asiento a Eva Torres" }),
    );
    expect(onSelect).toHaveBeenCalledWith("a3");
    await userEvent.click(
      within(ana).getByRole("button", { name: "Mover a Hugo Torres de asiento" }),
    );
    expect(onSelect).toHaveBeenCalledWith("a2");
  });

  it("volver a tocar al elegido lo suelta y en Modo Auditoría no hay botones", () => {
    const { rerender } = render(
      <SeatPassengersPanel
        passengers={PASSENGERS}
        selectedPassengerId="a1"
        onSelectPassenger={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Asignar asiento a Ana Torres" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    rerender(<SeatPassengersPanel passengers={PASSENGERS} selectedPassengerId={null} />);
    expect(screen.queryByRole("button", { name: /Asignar asiento/ })).not.toBeInTheDocument();
  });

  it("sin pasajeros con derecho a asiento muestra el estado vacío", () => {
    render(<SeatPassengersPanel passengers={[]} selectedPassengerId={null} />);
    expect(screen.getByText("Aún no hay pasajeros por sentar")).toBeInTheDocument();
  });
});

describe("Staff desde la lista", () => {
  it("cuenta 'Staff asignado: X de Y' con los bloqueos", () => {
    seats = [{ seatLabel: "2", status: "BLOCKED", passenger: null }];
    expect(getStaffSeatSummary(layoutMap as never, seats as never, 2)).toMatchObject({
      assigned: 1,
      remaining: 1,
      canBlockMore: true,
      blockedLabels: ["2"],
      freeSeatLabels: ["1", "3", "4", "5", "6"],
    });
  });

  it("asigna un asiento libre a staff desde el selector y libera uno bloqueado", async () => {
    seats = [{ seatLabel: "2", status: "BLOCKED", passenger: null }];
    const onPickingChange = vi.fn();
    const { rerender } = render(
      <StaffSeatsSection
        tourId="t1"
        layoutMap={layoutMap as never}
        staffCapacity={2}
        isPicking={false}
        onPickingChange={onPickingChange}
      />,
    );
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Asignar asiento a staff" }));
    expect(onPickingChange).toHaveBeenCalledWith(true);

    rerender(
      <StaffSeatsSection
        tourId="t1"
        layoutMap={layoutMap as never}
        staffCapacity={2}
        isPicking
        onPickingChange={onPickingChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Reservar asiento 4 para staff" }));
    expect(updateSeat).toHaveBeenCalledWith(
      { seatLabel: "4", status: "BLOCKED", passengerId: null },
      expect.any(Object),
    );
    expect(onPickingChange).toHaveBeenLastCalledWith(false);

    await userEvent.click(screen.getByRole("button", { name: "Liberar asiento 2 de staff" }));
    expect(updateSeat).toHaveBeenLastCalledWith(
      { seatLabel: "2", status: "AVAILABLE", passengerId: null },
      expect.any(Object),
    );
  });

  it("al llegar al cupo deshabilita la acción y explica por qué", () => {
    seats = [{ seatLabel: "2", status: "BLOCKED", passenger: null }];
    render(
      <StaffSeatsSection
        tourId="t1"
        layoutMap={layoutMap as never}
        staffCapacity={1}
        isPicking={false}
        onPickingChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Asignar asiento a staff" })).toBeDisabled();
    expect(screen.getByText("Completo")).toBeInTheDocument();
    expect(screen.getByText(/Ya está ocupado el lugar de staff/)).toBeInTheDocument();
  });

  it("sin cupo de staff lo explica; en Modo Auditoría no ofrece acciones", () => {
    const { rerender } = render(
      <StaffSeatsSection
        tourId="t1"
        layoutMap={layoutMap as never}
        staffCapacity={0}
        isPicking={false}
        onPickingChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/no tiene lugares de staff/)).toBeInTheDocument();
    rerender(
      <StaffSeatsSection
        tourId="t1"
        layoutMap={layoutMap as never}
        staffCapacity={2}
        readOnly
        isPicking={false}
      />,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("el croquis muestra el contador y en modo staff bloquea el asiento tocado", async () => {
    seats = [{ seatLabel: "1", status: "BLOCKED", passenger: null }];
    const onPicking = vi.fn();
    render(
      <SeatMapCanvas
        tourId="t1"
        layoutMap={layoutMap as never}
        activePassengers={[]}
        staffCapacity={3}
        isPickingStaffSeat
        onPickingStaffSeatChange={onPicking}
      />,
    );
    expect(screen.getByText(/Staff asignado:/).textContent).toContain("1 de 3");
    await userEvent.click(screen.getByRole("button", { name: "Reservar asiento 6 para staff" }));
    expect(updateSeat).toHaveBeenCalledWith(
      { seatLabel: "6", status: "BLOCKED", passengerId: null },
      expect.any(Object),
    );
    expect(onPicking).toHaveBeenCalledWith(false);
  });
});
