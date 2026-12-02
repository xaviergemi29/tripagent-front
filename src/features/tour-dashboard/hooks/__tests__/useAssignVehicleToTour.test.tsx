import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAssignVehicleToTour } from "../useTourDashboard";
import { TOUR_DASHBOARD_KEYS, TOUR_KEYS } from "@/shared/api/query-keys";

// Asignar o cambiar la unidad puede bajar `maxCapacity` (2026-11-29): invalida el detalle y el
// listado de tours, avisa el ajuste y no duplica con un toast el 409 que el modal muestra en línea.
const patch = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiClient: { patch: (...a: unknown[]) => patch(...a) },
}));
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}));

function setup() {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useAssignVehicleToTour(), { wrapper });
  return { result, invalidate };
}

beforeEach(() => vi.clearAllMocks());

describe("useAssignVehicleToTour", () => {
  it("con ajuste de capacidad: toast con la nueva cifra e invalida dashboard, detalle y listado", async () => {
    patch.mockResolvedValue({
      id: "t1",
      vehicleId: "v1",
      maxCapacity: 14,
      capacityAdjustment: { previousMaxCapacity: 20, newMaxCapacity: 14 },
    });
    const { result, invalidate } = setup();
    await act(() => result.current.mutateAsync({ tourId: "t1", templateId: "tpl" }));

    expect(patch).toHaveBeenCalledWith("/tours/t1/vehicle", { templateId: "tpl" });
    expect(toastSuccess).toHaveBeenCalledWith(
      "Vehículo asignado. La capacidad del tour se ajustó a 14 lugares.",
      expect.anything(),
    );
    const keys = invalidate.mock.calls.map(([filter]) => filter?.queryKey);
    expect(keys).toContainEqual(TOUR_DASHBOARD_KEYS.detail("t1"));
    expect(keys).toContainEqual(TOUR_KEYS.detail("t1"));
    expect(keys).toContainEqual(TOUR_KEYS.lists());
  });

  it("sin ajuste: toast simple conservando la descripción de lo liberado", async () => {
    patch.mockResolvedValue({
      id: "t1",
      vehicleId: "v1",
      capacityAdjustment: null,
      releasedSeats: { passengers: 2, blocked: 0 },
    });
    const { result } = setup();
    await act(() => result.current.mutateAsync({ tourId: "t1", templateId: "tpl" }));
    expect(toastSuccess).toHaveBeenCalledWith("Vehículo asignado correctamente.", {
      description: expect.stringContaining("2 pasajero(s)"),
    });
  });

  it("409 VEHICLE_CAPACITY_INSUFFICIENT: sin toast genérico y recarga el dashboard", async () => {
    patch.mockRejectedValue({ status: 409, code: "VEHICLE_CAPACITY_INSUFFICIENT", message: "x" });
    const { result, invalidate } = setup();
    await act(async () => {
      await result.current.mutateAsync({ tourId: "t1", templateId: "tpl" }).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toastError).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: TOUR_DASHBOARD_KEYS.detail("t1") });
  });

  it("otros errores sí muestran el toast", async () => {
    patch.mockRejectedValue({ status: 500, message: "Error interno" });
    const { result } = setup();
    await act(async () => {
      await result.current.mutateAsync({ tourId: "t1", templateId: "tpl" }).catch(() => undefined);
    });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
