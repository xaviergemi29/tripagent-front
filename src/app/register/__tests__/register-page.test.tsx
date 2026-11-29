import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RegistroPage from "../page";
import { PendingRegistrationView } from "@/features/external-registration/components/PendingRegistrationView";
import { BookingSuccessView } from "@/features/external-registration/components/BookingSuccessView";
import { PartialPaymentView } from "@/features/external-registration/components/PartialPaymentView";
import { PaidBookingView } from "@/features/external-registration/components/PaidBookingView";
import { CancelledBookingView } from "@/features/external-registration/components/CancelledBookingView";
import { RegistrationDataCleanup } from "@/features/external-registration/components/RegistrationDataCleanup";

// Solo `PENDING_REGISTRATION` pide verificar al titular; los estados posteriores al registro abren
// directo su vista (instrucciones de pago, estado de cuenta, pase de abordaje).

// El Server Component async se llama como función: el runtime del React Compiler necesita una caché.
vi.mock("react/compiler-runtime", () => ({
  c: (size: number) => new Array(size).fill(Symbol.for("react.memo_cache_sentinel")),
}));

const META = {
  agency: {
    name: "Viajes Xalapa",
    logoPath: null,
    phone: "+522281234500",
    phoneCountry: "MX",
    address: null,
  },
};

const stubValidate = (body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => body })),
  );

const renderPage = async () =>
  (await RegistroPage({ searchParams: Promise.resolve({ token: "tok" }) })) as ReactElement<
    Record<string, unknown>
  >;

describe("/register", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("PENDING_REGISTRATION: verificación del titular con el nombre enmascarado y el país de la agencia", async () => {
    stubValidate({
      isValid: true,
      flowState: "PENDING_REGISTRATION",
      meta: META,
      data: { holderHint: { maskedName: "An* To****" }, agencyName: "Viajes Xalapa" },
    });
    const page = await renderPage();
    expect(page.type).toBe(PendingRegistrationView);
    expect(page.props).toMatchObject({
      token: "tok",
      holderHint: { maskedName: "An* To****" },
      agencyPhone: "+522281234500",
      agencyPhoneCountry: "MX",
    });
    // Ningún dato personal del titular llega antes de verificar.
    expect(page.props).not.toHaveProperty("prefillData");
  });

  it.each([
    ["PENDING_PAYMENT", BookingSuccessView],
    ["PARTIAL_PAYMENT", PartialPaymentView],
    ["PAID", PaidBookingView],
    ["CANCELLED", CancelledBookingView],
  ])(
    "%s abre directo su vista, sin verificación, y limpia lo guardado del registro",
    async (flowState, View) => {
      stubValidate({ isValid: true, flowState, meta: META, data: { bookingId: "b1" } });
      const page = await renderPage();
      const [view, cleanup] = (page.props as { children: ReactElement<Record<string, unknown>>[] })
        .children;
      expect(view!.type).toBe(View);
      expect(view!.type).not.toBe(PendingRegistrationView);
      expect(cleanup!.type).toBe(RegistrationDataCleanup);
      expect(cleanup!.props).toEqual({ token: "tok" });
    },
  );
});
