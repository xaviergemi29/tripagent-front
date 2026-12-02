import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePublicTravelerLookup } from "../usePublicTravelerLookup";
import { useCreateBooking } from "../useBookings";
import type { BookingInput } from "../../schemas/booking.schema";

// OBS-029: la búsqueda de viajeros y el registro del Magic Link viajan con `X-Holder-Token`; un 401
// `HOLDER_TOKEN_INVALID` de la búsqueda pide volver a verificar al titular.

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      })
    }
  >
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});

describe("X-Holder-Token", () => {
  it("la búsqueda por WhatsApp envía el token del titular", async () => {
    get.mockResolvedValue({ fullName: "Eva Torres" });
    const { result } = renderHook(
      () =>
        usePublicTravelerLookup("tok", {
          holderAccessToken: "holder-1",
          onHolderSessionExpired: vi.fn(),
        }),
      { wrapper },
    );
    await expect(result.current.lookupTraveler("+522281422143")).resolves.toEqual({
      fullName: "Eva Torres",
    });
    // El "+" del E.164 viaja como %2B.
    expect(get).toHaveBeenCalledWith("/magic-tokens/tok/lookup-traveler?phone=%2B522281422143", {
      headers: { "X-Holder-Token": "holder-1" },
    });
  });

  it("un 401 HOLDER_TOKEN_INVALID de la búsqueda borra la sesión; otros errores se ignoran", async () => {
    const onHolderSessionExpired = vi.fn();
    const { result } = renderHook(
      () => usePublicTravelerLookup("tok", { holderAccessToken: "h", onHolderSessionExpired }),
      { wrapper },
    );
    get.mockRejectedValueOnce({ status: 500, message: "Error interno del servidor" });
    await expect(result.current.lookupTraveler("+522281000001")).resolves.toBeNull();
    expect(onHolderSessionExpired).not.toHaveBeenCalled();

    get.mockRejectedValueOnce({
      status: 401,
      code: "HOLDER_TOKEN_INVALID",
      message: "Tu sesión de verificación expiró.",
    });
    await expect(result.current.lookupTraveler("+522281000002")).resolves.toBeNull();
    expect(onHolderSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("el registro envía el token del titular en el header", async () => {
    post.mockResolvedValue({ bookingId: "b1" });
    const { result } = renderHook(() => useCreateBooking(), { wrapper });
    const booking = { token: "tok" } as BookingInput;
    result.current.mutate({ booking, holderAccessToken: "holder-1" });
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith("/bookings/public/register", booking, {
      headers: { "X-Holder-Token": "holder-1" },
    });
  });
});
