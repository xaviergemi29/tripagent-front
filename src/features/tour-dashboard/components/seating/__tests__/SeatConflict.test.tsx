import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeatMapCanvas } from "../SeatMapCanvas";

// OBS-039: si la API responde 409 (asiento ocupado o bloqueado para staff) el operador confirma
// antes de reemplazarlo; "Elegir otro asiento" conserva al pasajero seleccionado.

type MutateOptions = {
  onSuccess?: () => void;
  onError?: (error: unknown) => void;
  onSettled?: () => void;
};
const updateSeat = vi.fn<(vars: unknown, options?: MutateOptions) => void>();
vi.mock("@/features/tour-dashboard/hooks/useTourSeats", () => ({
  useIsSavingSeat: () => false,
  useTourSeats: () => ({ data: [] }),
  useUpdateSeat: () => ({ mutate: updateSeat }),
}));

const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), info: vi.fn(), error: vi.fn() },
}));

const assignableSeats = () =>
  screen.queryAllByTitle("Disponible").filter((el) => el.className.includes("border-dashed"));

function Harness() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setSelected("pA")}>
        Seleccionar Ana
      </button>
      <SeatMapCanvas
        tourId="t1"
        layoutMap={
          [
            [
              { type: "SEAT", label: "1", kind: "PASSENGER" },
              "AISLE",
              { type: "SEAT", label: "2", kind: "PASSENGER" },
            ],
          ] as never
        }
        activePassengers={[{ id: "pA", fullName: "Ana Torres", bookingId: "b1" }]}
        selectedPassengerId={selected}
        onSelectedPassengerChange={setSelected}
      />
    </>
  );
}

/** Selecciona a Ana, toca el asiento 1 y la API lo rechaza con el 409 indicado. */
async function attemptWithConflict(error: Record<string, unknown>) {
  render(<Harness />);
  await userEvent.click(screen.getByRole("button", { name: "Seleccionar Ana" }));
  await userEvent.click(assignableSeats()[0]);
  act(() => updateSeat.mock.calls[0][1]?.onError?.({ status: 409, message: "x", ...error }));
}

/** La descripción lleva nombres en <strong>: se compara el texto completo del contenedor. */
const description = () =>
  document.querySelector('[data-slot="alert-dialog-description"]')?.textContent;

beforeEach(() => vi.clearAllMocks());

describe("SeatMapCanvas: asiento ocupado o bloqueado (OBS-039)", () => {
  it("SEAT_ALREADY_OCCUPIED: abre el diálogo con los textos exactos", async () => {
    await attemptWithConflict({ code: "SEAT_ALREADY_OCCUPIED", occupantName: "María López" });

    expect(await screen.findByText("El asiento 1 ya está ocupado")).toBeInTheDocument();
    expect(description()).toBe(
      "Hace unos momentos se asignó a María López.Si continúas, María López regresará a la lista por acomodar y el lugar quedará para Ana Torres.",
    );
    expect(
      Array.from(document.querySelectorAll('[data-slot="alert-dialog-description"] strong')).map(
        (el) => el.textContent,
      ),
    ).toEqual(["María López", "María López", "Ana Torres"]);
    expect(screen.getByRole("button", { name: "Elegir otro asiento" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reasignar asiento" })).toBeInTheDocument();
  });

  it("Elegir otro asiento: cierra el diálogo y conserva al pasajero seleccionado", async () => {
    await attemptWithConflict({ code: "SEAT_ALREADY_OCCUPIED", occupantName: "María López" });

    await userEvent.click(await screen.findByRole("button", { name: "Elegir otro asiento" }));

    expect(screen.queryByText("El asiento 1 ya está ocupado")).not.toBeInTheDocument();
    // Ana sigue seleccionada: los asientos libres siguen listos para asignar.
    expect(assignableSeats().length).toBeGreaterThan(0);
    expect(updateSeat).toHaveBeenCalledTimes(1); // no se reintentó
  });

  it("Reasignar asiento: reintenta con force true y avisa al terminar", async () => {
    await attemptWithConflict({ code: "SEAT_ALREADY_OCCUPIED", occupantName: "María López" });

    await userEvent.click(await screen.findByRole("button", { name: "Reasignar asiento" }));

    expect(updateSeat).toHaveBeenCalledTimes(2);
    expect(updateSeat.mock.calls[1][0]).toMatchObject({
      seatLabel: "1",
      status: "ASSIGNED",
      passengerId: "pA",
      force: true,
    });
    // Mientras guarda, el diálogo sigue abierto y no hay aviso de éxito.
    expect(screen.getByText("El asiento 1 ya está ocupado")).toBeInTheDocument();
    expect(toastSuccess).not.toHaveBeenCalled();

    act(() => {
      updateSeat.mock.calls[1][1]?.onSuccess?.();
      updateSeat.mock.calls[1][1]?.onSettled?.();
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      "Asiento 1 asignado a Ana Torres. María López volvió a la lista por acomodar.",
    );
    expect(screen.queryByText("El asiento 1 ya está ocupado")).not.toBeInTheDocument();
  });

  it("SEAT_BLOCKED_FOR_STAFF: textos exactos y reintento con force true", async () => {
    await attemptWithConflict({ code: "SEAT_BLOCKED_FOR_STAFF" });

    expect(await screen.findByText("El asiento 1 está reservado para staff")).toBeInTheDocument();
    expect(description()).toBe(
      "Este lugar está apartado para el equipo del viaje.Si lo asignas a Ana Torres, dejará de estar reservado para staff.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Usar este asiento" }));
    expect(updateSeat.mock.calls[1][0]).toMatchObject({ seatLabel: "1", force: true });

    act(() => updateSeat.mock.calls[1][1]?.onSuccess?.());
    expect(toastSuccess).toHaveBeenCalledWith(
      "Asiento 1 asignado a Ana Torres y liberado de staff.",
    );
  });

  it("otro error (p. ej. anticipo no cubierto) no abre el diálogo", async () => {
    await attemptWithConflict({ code: undefined });
    expect(screen.queryByRole("button", { name: "Reasignar asiento" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar este asiento" })).not.toBeInTheDocument();
  });
});
