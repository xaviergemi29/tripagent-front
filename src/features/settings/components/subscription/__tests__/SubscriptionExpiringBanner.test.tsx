import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionExpiringBanner } from "../SubscriptionExpiringBanner";
import { SubscriptionReadOnlyBanner } from "../SubscriptionReadOnlyBanner";
import type { SubscriptionOutput } from "../../../schemas/subscription.schema";

// Aviso preventivo (2026-11-30): la API entrega `daysUntilExpiration` (días calendario de CDMX) y el
// front solo decide si lo muestra (≤ 5 días y la cuenta aún opera), con el texto de cada estado.

let subscription: Partial<SubscriptionOutput> | undefined;
let isLoading = false;
vi.mock("../../../hooks/useAgencySubscription", () => ({
  useAgencySubscription: () => ({ data: subscription, isLoading }),
}));

const SUBSCRIPTION_HREF = "/settings?tab=subscription";
// 30 de noviembre de 2026, 23:59 en CDMX.
const PERIOD_END = "2026-12-01T05:59:59.999Z";

const trialing = (daysUntilExpiration: number | null): Partial<SubscriptionOutput> => ({
  status: "trialing",
  isReadOnly: false,
  trialExpired: false,
  daysUntilExpiration,
  trialEndsAt: "2026-11-28T23:59:59.000Z",
  currentPeriodEndsAt: null,
  priceMxn: 999,
});

const withPlan = (
  status: "active" | "cancel_scheduled",
  daysUntilExpiration: number | null,
): Partial<SubscriptionOutput> => ({
  status,
  isReadOnly: false,
  trialExpired: false,
  daysUntilExpiration,
  trialEndsAt: "2026-10-01T00:00:00.000Z",
  currentPeriodEndsAt: PERIOD_END,
  priceMxn: 999,
});

beforeEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  subscription = undefined;
  isLoading = false;
});

describe("Cuándo se muestra", () => {
  it.each([
    ["más de 5 días", trialing(6)],
    ["sin vencimiento próximo (null)", trialing(null)],
    ["plan activo sin días que avisar", withPlan("active", null)],
  ])("no se dibuja con %s", (_label, data) => {
    subscription = data;
    const { container } = render(<SubscriptionExpiringBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("no se dibuja mientras carga ni en Solo Lectura, aunque llegaran días", () => {
    const { container, rerender } = render(<SubscriptionExpiringBanner />);
    expect(container).toBeEmptyDOMElement();

    subscription = { ...trialing(3), isReadOnly: true };
    rerender(<SubscriptionExpiringBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("nunca convive con el banner crítico del Modo Solo Lectura", () => {
    subscription = { ...trialing(null), isReadOnly: true, trialExpired: true };
    render(
      <>
        <SubscriptionReadOnlyBanner />
        <SubscriptionExpiringBanner />
      </>,
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByText(/Tu prueba gratuita terminó/)).toBeInTheDocument();
    expect(screen.queryByText(/Tu prueba gratuita termina /)).not.toBeInTheDocument();
  });
});

describe("Texto y CTA por estado", () => {
  it("trialing: avisa que la prueba termina y lleva a activar el plan con el precio", () => {
    subscription = trialing(5);
    render(<SubscriptionExpiringBanner />);

    expect(screen.getByText(/Tu prueba gratuita termina en 5 días/)).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: "Activar plan por $999.00 MXN/mes" });
    expect(cta).toHaveAttribute("href", SUBSCRIPTION_HREF);
  });

  it("active con tarjeta: recuerda el corte con su fecha y lleva a los métodos de pago", () => {
    subscription = { ...withPlan("active", 3), stripePaymentLink: "https://buy.stripe.com/x" };
    render(<SubscriptionExpiringBanner />);

    expect(screen.getByText(/El periodo de tu plan vence en 3 días/)).toBeInTheDocument();
    expect(screen.getByText(/30 de noviembre de 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver métodos de pago" })).toHaveAttribute(
      "href",
      SUBSCRIPTION_HREF,
    );
  });

  it("active sin tarjeta: habla solo de transferencia SPEI", () => {
    subscription = {
      ...withPlan("active", 3),
      stripePaymentLink: null,
      speiDetails: { bank: "B", beneficiary: "T", clabe: "012180015551234567", reference: "R-1" },
    };
    render(<SubscriptionExpiringBanner />);

    expect(screen.getByText(/pagar por transferencia SPEI/)).toBeInTheDocument();
    expect(screen.queryByText(/con tarjeta/)).toBeNull();
    expect(screen.getByRole("link", { name: "Cómo pagar por SPEI" })).toHaveAttribute(
      "href",
      SUBSCRIPTION_HREF,
    );
  });

  it("active sin ningún canal: copy genérico sin mencionar SPEI ni tarjeta", () => {
    subscription = { ...withPlan("active", 3), stripePaymentLink: null, speiDetails: null };
    render(<SubscriptionExpiringBanner />);

    expect(screen.getByText(/cómo renovar tu plan/)).toBeInTheDocument();
    expect(screen.queryByText(/SPEI|tarjeta/)).toBeNull();
  });

  it("cancel_scheduled: avisa del paso a solo lectura y lleva a Suscripción para reactivar", () => {
    subscription = withPlan("cancel_scheduled", 2);
    render(<SubscriptionExpiringBanner />);

    expect(
      screen.getByText(/Tu cancelación programada se hará efectiva en 2 días/),
    ).toBeInTheDocument();
    expect(screen.getByText(/modo solo lectura/)).toBeInTheDocument();
    expect(screen.getByText(/reactivar tu suscripción/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revisar mi suscripción" })).toHaveAttribute(
      "href",
      SUBSCRIPTION_HREF,
    );
  });
});

describe("Formato de los días", () => {
  it("0 días dice «hoy», nunca «en 0 días»", () => {
    subscription = trialing(0);
    const { rerender } = render(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/Tu prueba gratuita termina hoy/)).toBeInTheDocument();
    expect(screen.queryByText(/en 0 días/)).not.toBeInTheDocument();

    subscription = withPlan("active", 0);
    rerender(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/El periodo de tu plan vence hoy/)).toBeInTheDocument();

    subscription = withPlan("cancel_scheduled", 0);
    rerender(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/se hará efectiva hoy/)).toBeInTheDocument();
  });

  it("1 día va en singular y de 2 a 5 en plural", () => {
    subscription = trialing(1);
    const { rerender } = render(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/termina en 1 día\./)).toBeInTheDocument();

    for (const days of [2, 3, 4, 5]) {
      subscription = trialing(days);
      rerender(<SubscriptionExpiringBanner />);
      expect(screen.getByText(new RegExp(`termina en ${days} días`))).toBeInTheDocument();
    }
  });
});

describe("Cierre durante la sesión", () => {
  it("cerrarlo lo oculta y lo recuerda en esta pestaña (sessionStorage)", () => {
    subscription = trialing(4);
    const { unmount } = render(<SubscriptionExpiringBanner />);

    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(1);

    // Otra navegación dentro de la misma sesión: sigue cerrado.
    unmount();
    const { container } = render(<SubscriptionExpiringBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("reaparece cada día con la pestaña abierta, hasta el aviso de «hoy»", () => {
    subscription = trialing(5);
    const { rerender } = render(<SubscriptionExpiringBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    // Mismo día: sigue cerrado. Al día siguiente (4 días) vuelve a aparecer.
    subscription = trialing(5);
    rerender(<SubscriptionExpiringBanner />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    for (const days of [4, 1]) {
      subscription = trialing(days);
      rerender(<SubscriptionExpiringBanner />);
      expect(screen.getByRole("status")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    }

    subscription = trialing(0);
    rerender(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/Tu prueba gratuita termina hoy/)).toBeInTheDocument();
  });

  it("la «X» tiene área táctil suficiente y el aviso usa fondo suave", () => {
    subscription = trialing(3);
    render(<SubscriptionExpiringBanner />);

    const close = screen.getByRole("button", { name: "Cerrar aviso" });
    expect(close).toHaveClass("min-h-9", "min-w-9", "p-2");
    expect(screen.getByRole("status")).toHaveClass("bg-amber-50");
  });

  it("reaparece si cambia el estado o la fecha del vencimiento", () => {
    subscription = trialing(4);
    const { rerender } = render(<SubscriptionExpiringBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    subscription = withPlan("active", 4); // otro estado
    rerender(<SubscriptionExpiringBanner />);
    expect(screen.getByText(/El periodo de tu plan vence/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));

    subscription = { ...withPlan("active", 4), currentPeriodEndsAt: "2027-01-01T05:59:59.999Z" };
    rerender(<SubscriptionExpiringBanner />); // otra fecha de corte
    expect(screen.getByText(/El periodo de tu plan vence/)).toBeInTheDocument();
  });

  it("con el almacenamiento bloqueado el aviso se muestra y se puede cerrar", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    subscription = trialing(2);
    render(<SubscriptionExpiringBanner />);

    expect(screen.getByText(/Tu prueba gratuita termina en 2 días/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
