import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useIsSavingSeat, useUpdateSeat, type SeatInfo } from "../useTourSeats";
import { TOUR_DASHBOARD_KEYS, TOUR_SEAT_KEYS } from "@/shared/api/query-keys";

// Asignar un asiento se ve al instante (con el nombre real y "guardando") y la lista de
// "Faltan por acomodar" lo refleja sin esperar la recarga del dashboard (2026-11-17).

let resolvePatch: () => void = () => {};
const patch = vi.fn(
  () =>
    new Promise<void>((resolve) => {
      resolvePatch = resolve;
    }),
);
vi.mock("@/lib/api-client", () => ({
  apiClient: { patch: (...a: unknown[]) => patch(...(a as [])) },
}));
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: (...a: unknown[]) => toastError(...a) },
}));

describe("useUpdateSeat", () => {
  it("pinta el asiento con el nombre real, lo marca como guardando y no envía el nombre a la API", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData<SeatInfo[]>(TOUR_SEAT_KEYS.byTour("t1"), []);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({ update: useUpdateSeat("t1"), saving: useIsSavingSeat("t1") }),
      { wrapper },
    );

    act(() =>
      result.current.update.mutate({
        seatLabel: "7",
        status: "ASSIGNED",
        passengerId: "p1",
        passengerName: "Ana Torres",
      }),
    );

    await waitFor(() =>
      expect(queryClient.getQueryData(TOUR_SEAT_KEYS.byTour("t1"))).toEqual([
        {
          seatLabel: "7",
          status: "ASSIGNED",
          passenger: { id: "p1", fullName: "Ana Torres" },
          isPending: true,
        },
      ]),
    );
    expect(result.current.saving).toBe(true);
    expect(patch).toHaveBeenCalledWith("/seats/t1/seats/7", {
      seatLabel: "7",
      status: "ASSIGNED",
      passengerId: "p1",
    });

    act(() => resolvePatch());
    await waitFor(() => expect(result.current.saving).toBe(false));
  });

  const setup = () => {
    const queryClient = new QueryClient();
    const previous: SeatInfo[] = [
      { seatLabel: "3", status: "ASSIGNED", passenger: { id: "p9", fullName: "María López" } },
    ];
    queryClient.setQueryData<SeatInfo[]>(TOUR_SEAT_KEYS.byTour("t1"), previous);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useUpdateSeat("t1"), { wrapper });
    return { queryClient, previous, invalidate, result };
  };

  it("OBS-039: un 409 de asiento ocupado revierte, recarga y no muestra el toast genérico", async () => {
    patch.mockRejectedValueOnce({
      status: 409,
      message: "ocupado",
      code: "SEAT_ALREADY_OCCUPIED",
      occupantName: "María López",
    });
    const { queryClient, previous, invalidate, result } = setup();
    toastError.mockClear();

    act(() => result.current.mutate({ seatLabel: "3", status: "ASSIGNED", passengerId: "p1" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toastError).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(TOUR_SEAT_KEYS.byTour("t1"))).toEqual(previous);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: TOUR_SEAT_KEYS.byTour("t1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: TOUR_DASHBOARD_KEYS.detail("t1") });
  });

  it("OBS-039: un 409 de bloqueo de staff tampoco muestra el toast genérico", async () => {
    patch.mockRejectedValueOnce({ status: 409, message: "staff", code: "SEAT_BLOCKED_FOR_STAFF" });
    const { result } = setup();
    toastError.mockClear();

    act(() => result.current.mutate({ seatLabel: "3", status: "ASSIGNED", passengerId: "p1" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toastError).not.toHaveBeenCalled();
  });

  it("otros errores siguen mostrando el toast con el mensaje de la API", async () => {
    patch.mockRejectedValueOnce({ status: 409, message: "anticipo no cubierto" });
    const { result } = setup();
    toastError.mockClear();

    act(() => result.current.mutate({ seatLabel: "3", status: "ASSIGNED", passengerId: "p1" }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });

  it("OBS-039: force true se envía a la API; sin force el cuerpo no lo lleva", async () => {
    patch.mockResolvedValue(undefined);
    patch.mockClear();
    const { result } = setup();

    act(() =>
      result.current.mutate({ seatLabel: "3", status: "ASSIGNED", passengerId: "p1", force: true }),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(patch).toHaveBeenLastCalledWith("/seats/t1/seats/3", {
      seatLabel: "3",
      status: "ASSIGNED",
      passengerId: "p1",
      force: true,
    });

    act(() => result.current.mutate({ seatLabel: "3", status: "ASSIGNED", passengerId: "p1" }));
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect((patch.mock.calls[1] as unknown[])[1]).not.toHaveProperty("force");
  });
});
