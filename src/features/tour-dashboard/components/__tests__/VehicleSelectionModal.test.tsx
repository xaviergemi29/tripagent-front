import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VehicleSelectionModal } from "../seating/VehicleSelectionModal";

// Candado de capacidad tour ↔ vehículo (2026-11-29): opciones bloqueadas, aviso de ajuste de cupo
// (también en la primera asignación), avisos de liberación y 409 de respaldo en línea.

const ok = (data: unknown) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });
const assignVehicle = vi.fn();

const template = (id: string, name: string, passenger: number) => ({
  id,
  code: id,
  name,
  description: "",
  layoutMap: [["1", "2"]],
  capacity: { total: passenger, passenger },
});
const TEMPLATES = [
  template("t14", "Sprinter 14", 14),
  template("t20", "Sprinter 20", 20),
  template("t50", "Autobús 50", 50),
];
let vehicles: unknown[] = [];
let seats: unknown[] = [];

vi.mock("@/features/tour-dashboard/hooks/useTourSeats", () => ({
  useTourSeats: () => ok(seats),
}));
vi.mock("@/features/vehicles/hooks/useVehicleTemplates", () => ({
  useVehicleTemplates: () => ok(TEMPLATES),
}));
vi.mock("@/features/tour-dashboard/hooks/useTourDashboard", () => ({
  useVehicles: () => ok(vehicles),
  useAssignVehicleToTour: () => ({ mutateAsync: assignVehicle, isPending: false }),
}));

const baseProps = {
  tourId: "tour-1",
  isOpen: true,
  onClose: vi.fn(),
  occupiedSeats: 12,
  staffCapacity: 1,
  maxCapacity: 20,
  assignedSeatsCount: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vehicles = [];
  seats = [];
});

describe("VehicleSelectionModal — candado de capacidad", () => {
  it("sin vehículo previo: título, descripción y botón de la primera asignación", () => {
    render(<VehicleSelectionModal {...baseProps} />);
    expect(screen.getByText("Asignar vehículo al tour")).toBeInTheDocument();
    expect(
      screen.getByText(/La capacidad física define el límite máximo de lugares/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Asignar vehículo/ })).toBeDisabled();
  });

  it("bloquea la unidad que no cubre ocupados + staff con el motivo exacto", () => {
    render(<VehicleSelectionModal {...baseProps} occupiedSeats={19} />);
    const sprinter14 = screen.getByRole("button", { name: /Sprinter 14/ });
    expect(sprinter14).toBeDisabled();
    expect(sprinter14).toHaveTextContent(
      "No alcanza: requiere 20 lugares (19 ocupados + 1 staff).",
    );
    expect(screen.getByRole("button", { name: /Sprinter 20/ })).toBeEnabled();
  });

  it("bloquea la unidad que no supera el staff con su motivo", () => {
    render(<VehicleSelectionModal {...baseProps} occupiedSeats={0} staffCapacity={14} />);
    expect(screen.getByRole("button", { name: /Sprinter 14/ })).toHaveTextContent(
      "No alcanza: el tour tiene 14 lugar(es) de staff configurados.",
    );
  });

  it("una unidad menor que la capacidad: badge y aviso de ajuste, también en la primera asignación", async () => {
    const user = userEvent.setup();
    render(<VehicleSelectionModal {...baseProps} />);
    const sprinter14 = screen.getByRole("button", { name: /Sprinter 14/ });
    expect(sprinter14).toHaveTextContent("Ajusta cupo a 14");

    await user.click(sprinter14);
    expect(
      screen.getByText(
        /La capacidad total del tour se ajustará de 20 a 14 lugares \(13 disponibles para venta \+ 1 staff\) para evitar sobreventa\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Asignar vehículo/ })).toBeEnabled();
  });

  it("una unidad que no obliga a ajustar no muestra aviso", async () => {
    const user = userEvent.setup();
    render(<VehicleSelectionModal {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /Autobús 50/ }));
    expect(screen.queryByText(/se ajustará de/)).not.toBeInTheDocument();
  });

  it("al cambiar de unidad avisa cuántos asientos y bloqueos se liberan", async () => {
    seats = [
      { seatLabel: "20", status: "ASSIGNED", passenger: { id: "p1", fullName: "Ana" } },
      { seatLabel: "1", status: "ASSIGNED", passenger: { id: "p2", fullName: "Beto" } },
      { seatLabel: "9", status: "BLOCKED" },
    ];
    vehicles = [
      {
        id: "v-actual",
        templateId: "t20",
        name: "Sprinter 20",
        layoutMap: [["1", "20"]],
        capacity: { total: 20, passenger: 20 },
      },
    ];
    const user = userEvent.setup();
    render(
      <VehicleSelectionModal
        {...baseProps}
        currentVehicle={vehicles[0] as never}
        maxCapacity={14}
      />,
    );
    expect(screen.getByText("Cambiar vehículo del tour")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Autobús 50/ }));
    // El croquis de la plantilla de prueba solo tiene los asientos "1" y "2".
    expect(
      screen.getByText(
        /se liberarán 1 asiento\(s\) de pasajeros y 1 bloqueo\(s\) de staff que no existen en el nuevo croquis/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar cambio" })).toBeEnabled();
  });

  it("unidad anterior de la agencia: usa la misma regla", () => {
    vehicles = [
      {
        id: "legacy",
        templateId: null,
        name: "Sprinter anterior",
        layoutMap: [["1"]],
        capacity: { total: 10, passenger: 10 },
      },
    ];
    render(<VehicleSelectionModal {...baseProps} occupiedSeats={12} />);
    const legacy = screen.getByRole("button", { name: /Sprinter anterior/ });
    expect(legacy).toBeDisabled();
    expect(legacy).toHaveTextContent("requiere 13 lugares (12 ocupados + 1 staff)");
  });

  it("asigna con la plantilla elegida y cierra", async () => {
    assignVehicle.mockResolvedValue({});
    const onSuccess = vi.fn();
    const user = userEvent.setup();
    render(<VehicleSelectionModal {...baseProps} onSuccess={onSuccess} />);
    await user.click(screen.getByRole("button", { name: /Sprinter 20/ }));
    await user.click(screen.getByRole("button", { name: /Asignar vehículo/ }));
    expect(assignVehicle).toHaveBeenCalledWith({ tourId: "tour-1", templateId: "t20" });
    expect(onSuccess).toHaveBeenCalled();
    expect(baseProps.onClose).toHaveBeenCalled();
  });

  it("409 VEHICLE_CAPACITY_INSUFFICIENT: error en línea y el modal sigue abierto", async () => {
    assignVehicle.mockRejectedValue({
      status: 409,
      code: "VEHICLE_CAPACITY_INSUFFICIENT",
      message: "La unidad tiene 20 asientos y el tour necesita 22.",
    });
    const user = userEvent.setup();
    render(<VehicleSelectionModal {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /Sprinter 20/ }));
    await user.click(screen.getByRole("button", { name: /Asignar vehículo/ }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/necesita 22/)).toBeInTheDocument();
    expect(baseProps.onClose).not.toHaveBeenCalled();
  });
});
