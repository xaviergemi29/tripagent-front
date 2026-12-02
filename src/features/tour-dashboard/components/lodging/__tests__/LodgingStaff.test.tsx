import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  makeHotel,
  makeLodging,
  makeRoom,
  PASSENGERS,
} from "../../../utils/__tests__/lodging.fixtures";
import type { LodgingSlotOutput } from "../../../schemas/lodging.schema";

const lodgingQuery = vi.fn();
const assignMutate = vi.fn();
const unassignMutate = vi.fn();
const deleteBedMutate = vi.fn();
vi.mock("../../../hooks/useLodging", () => ({
  useTourLodging: () => lodgingQuery(),
  useLodgingActivity: () => ({
    busyRoomIds: new Set<string>(),
    registeringRooms: [],
    isUpdating: false,
  }),
  useRegisterLodgingRooms: () => ({ mutate: vi.fn(), isPending: false }),
  useAssignLodgingRoom: () => ({ mutate: assignMutate }),
  useUnassignLodgingSlot: () => ({ mutate: unassignMutate }),
  useUpdateLodgingRoom: () => ({ mutate: vi.fn() }),
  useDeleteLodgingBed: () => ({ mutate: deleteBedMutate, isPending: false }),
  useDeleteLodgingRoom: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteLodgingHotel: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateLodgingHotel: () => ({ mutate: vi.fn(), isPending: false, error: null, reset: vi.fn() }),
}));
vi.mock("@/shared/utils/clipboard", () => ({ copyToClipboard: async () => true }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { LodgingTabContent } from "../LodgingTabContent";
import { RoomCard } from "../RoomCard";
import { DeleteBedModal } from "../DeleteBedModal";
import { DeleteHotelModal } from "../DeleteHotelModal";
import { DeleteRoomModal } from "../DeleteRoomModal";

const staffSlot = (slotIndex: number): LodgingSlotOutput => ({
  slotIndex,
  bookingPassengerId: null,
  isStaff: true,
});

const baseProps = {
  tourId: "t1",
  tourTitle: "Huasteca",
  departureDateTime: "2026-11-14T06:00:00.000Z",
  returnDate: "2026-11-16",
  unassignedPassengersCount: 3,
};

describe("Hospedaje con staff: tablero", () => {
  beforeEach(() => {
    lodgingQuery.mockReset();
    assignMutate.mockReset();
    unassignMutate.mockReset();
  });

  it("sin staffCapacity no hay tarjeta de staff ni opción en la cama", async () => {
    lodgingQuery.mockReturnValue({ data: makeLodging([makeRoom("r2", { singleBeds: 2 })]) });
    render(<LodgingTabContent {...baseProps} />);
    expect(screen.queryByRole("region", { name: "Staff del tour" })).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /Asignar pasajero a Cama individual 1/ }),
    );
    expect(screen.queryByText("Asignar a Staff")).not.toBeInTheDocument();
  });

  it("asigna staff desde el panel lateral a una cama libre", async () => {
    lodgingQuery.mockReturnValue({
      data: makeLodging([makeRoom("r2", { singleBeds: 2 })], PASSENGERS, 2),
    });
    render(<LodgingTabContent {...baseProps} />);
    const staff = screen.getByRole("region", { name: "Staff del tour" });
    expect(within(staff).getByText("Staff · 2 por asignar")).toBeInTheDocument();
    expect(within(staff).getByText("Staff #1")).toBeInTheDocument();
    await userEvent.click(within(staff).getByRole("button", { name: "Asignar a Staff #1" }));
    await userEvent.click(screen.getByRole("button", { name: /· Cama individual 2$/ }));
    expect(assignMutate).toHaveBeenCalledWith({
      roomId: "r2",
      assignments: [{ slotIndex: 2, isStaff: true }],
    });
  });

  it("asigna staff desde una cama libre con la opción 'Asignar a Staff'", async () => {
    lodgingQuery.mockReturnValue({
      data: makeLodging([makeRoom("r2", { singleBeds: 2, slots: [staffSlot(1)] })], PASSENGERS, 2),
    });
    render(<LodgingTabContent {...baseProps} />);
    await userEvent.click(
      screen.getByRole("button", { name: /Asignar pasajero a Cama individual 2/ }),
    );
    expect(screen.getByText("Staff (1 de 2 asignados)")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Asignar a Staff"));
    expect(assignMutate).toHaveBeenCalledWith({
      roomId: "r2",
      assignments: [{ slotIndex: 2, isStaff: true }],
    });
  });

  it("con el cupo de staff completo en el hotel ya no ofrece asignar más", async () => {
    lodgingQuery.mockReturnValue({
      data: makeLodging(
        [makeRoom("r2", { singleBeds: 3, slots: [staffSlot(1), staffSlot(2)] })],
        PASSENGERS,
        2,
      ),
    });
    render(<LodgingTabContent {...baseProps} />);
    expect(screen.getByText("El cupo de staff de este hotel está completo.")).toBeInTheDocument();
    expect(screen.getByText("2 de 2 con cama")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /Asignar pasajero a Cama individual 3/ }),
    );
    expect(screen.queryByText("Asignar a Staff")).not.toBeInTheDocument();
  });

  it("el tope de staff es por hotel: otro hotel sin staff sigue ofreciéndolo", async () => {
    const full = makeHotel([makeRoom("r1", { singleBeds: 2, slots: [staffSlot(1)] })], {
      id: "h1",
      name: "Hotel Sierra",
    });
    const other = makeHotel([makeRoom("r9", { singleBeds: 2 })], { id: "h2", name: "Hotel Mar" });
    lodgingQuery.mockReturnValue({
      data: { ...makeLodging([], PASSENGERS, 1), hotels: [full, other] },
    });
    render(<LodgingTabContent {...baseProps} />);
    expect(screen.getByText("El cupo de staff de este hotel está completo.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hotel Mar" }));
    expect(screen.getByText("Staff · 1 por asignar")).toBeInTheDocument();
  });

  it("en solo consulta no ofrece asignar staff", () => {
    lodgingQuery.mockReturnValue({
      data: makeLodging([makeRoom("r2", { singleBeds: 2 })], PASSENGERS, 2),
    });
    render(<LodgingTabContent {...baseProps} readOnly />);
    expect(screen.queryByRole("button", { name: "Asignar a Staff #1" })).not.toBeInTheDocument();
  });

  it("la insignia de la pestaña y los KPIs no cuentan al staff como pasajero", () => {
    lodgingQuery.mockReturnValue({
      data: makeLodging(
        [makeRoom("r2", { singleBeds: 2, slots: [staffSlot(1), staffSlot(2)] })],
        PASSENGERS,
        2,
      ),
    });
    render(<LodgingTabContent {...baseProps} />);
    expect(screen.getByText("0 / 3")).toBeInTheDocument();
    expect(screen.getByText("0 camas libres")).toBeInTheDocument();
  });
});

describe("Hospedaje con staff: RoomCard", () => {
  function setup(room = makeRoom("r1", { singleBeds: 2, slots: [staffSlot(1)] })) {
    const handlers = { onAssign: vi.fn(), onUnassign: vi.fn() };
    render(
      <TooltipProvider>
        <RoomCard
          room={room}
          title="Doble · 2 individuales #1"
          passengersById={{}}
          availablePassengers={[]}
          {...handlers}
        />
      </TooltipProvider>,
    );
    return handlers;
  }

  it("dibuja el lugar de staff como 'Staff' y permite quitarlo", async () => {
    const { onUnassign } = setup();
    expect(screen.getByText("Staff")).toBeInTheDocument();
    expect(screen.queryByText("Pasajero")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Quitar a Staff de Cama individual 1" }),
    );
    expect(onUnassign).toHaveBeenCalledWith(1);
  });

  it("sin acciones (solo consulta) muestra Staff sin botón de quitar", () => {
    render(
      <TooltipProvider>
        <RoomCard
          room={makeRoom("r1", { singleBeds: 2, slots: [staffSlot(1)] })}
          title="Doble"
          passengersById={{}}
          availablePassengers={[]}
        />
      </TooltipProvider>,
    );
    expect(screen.getByText("Staff")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quitar a Staff/ })).not.toBeInTheDocument();
  });

  it("en una matrimonial caben dos staff (lado A y lado B)", () => {
    setup(makeRoom("r1", { matrimonialBeds: 1, slots: [staffSlot(1), staffSlot(2)] }));
    expect(screen.getAllByText("Staff")).toHaveLength(2);
    expect(screen.getByText("2/2 ocupados")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Quitar a Staff de .*lado A/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Quitar a Staff de .*lado B/ })).toBeInTheDocument();
  });
});

describe("Hospedaje con staff: eliminar con staff asignado", () => {
  const bed = {
    roomId: "r1",
    roomName: "Doble #1",
    slotIndex: 1,
    bedName: "cama individual 1",
    slotsCount: 1,
    assignedPassengers: [],
    staffCount: 1,
  };

  it("cama: avisa que el staff queda sin cama", () => {
    render(<DeleteBedModal targetBed={bed} onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("Staff")).toBeInTheDocument();
    expect(screen.getByText(/quedará sin cama asignada/)).toBeInTheDocument();
    expect(screen.queryByText(/está libre/)).not.toBeInTheDocument();
  });

  it("habitación: menciona los lugares de staff", () => {
    render(
      <DeleteRoomModal
        targetRoom={{
          roomId: "r1",
          roomName: "Doble #1",
          totalBeds: 2,
          assignedPassengersCount: 0,
          assignedStaffCount: 2,
        }}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText("2 lugares de staff")).toBeInTheDocument();
  });

  it("hotel: menciona los lugares de staff y lo confirma", async () => {
    const onConfirm = vi.fn();
    const target = {
      hotelId: "h1",
      hotelName: "Hotel Sierra",
      totalRooms: 2,
      assignedPassengersCount: 1,
      assignedStaffCount: 2,
    };
    render(<DeleteHotelModal targetHotel={target} onClose={vi.fn()} onConfirm={onConfirm} />);
    expect(screen.getByText(/2 lugares de staff/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sí, eliminar hotel" }));
    expect(onConfirm).toHaveBeenCalledWith(target);
  });
});
