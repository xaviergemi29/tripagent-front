import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StaffSharePage, { metadata } from "../page";
import { buildGate } from "@/features/staff-share/__tests__/staff-share.fixtures";

// El Server Component async se llama como función (sin renderer de React): el runtime del React
// Compiler necesita una caché; una nueva en cada llamada equivale a no memorizar.
vi.mock("react/compiler-runtime", () => ({
  c: (size: number) => new Array(size).fill(Symbol.for("react.memo_cache_sentinel")),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
const params = (token: string) => ({ params: Promise.resolve({ token }) });
const stubFetch = (status: number, body: unknown = {}) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: status < 400, status, json: async () => body })),
  );

describe("/s/[token]", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("no se indexa y lleva título propio", () => {
    expect(metadata.title).toBe("Lista de abordaje");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("dibuja encabezado, vigencia (CDMX) y la puerta del PIN, sin pasajeros", async () => {
    stubFetch(200, { data: buildGate() });
    render(await StaffSharePage(params("tok-1")));

    expect(screen.getByRole("heading", { name: "Zacatlán de las manzanas" })).toBeInTheDocument();
    expect(screen.getByText("Viajes Xalapa")).toBeInTheDocument();
    expect(screen.getAllByText("Lista de abordaje").length).toBeGreaterThan(0);
    expect(screen.getByText(/Vigente hasta 15 de diciembre de 2026, 11:59 PM/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ingresa el PIN de acceso" })).toBeInTheDocument();
    expect(screen.queryByText("Ana Torres Ruiz")).not.toBeInTheDocument();
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(init).toMatchObject({ cache: "no-store" });
    expect(init?.headers).not.toHaveProperty("X-Staff-Token");
  });

  it("404 → notFound()", async () => {
    stubFetch(404);
    await expect(StaffSharePage(params("x"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("429, 500 y red → pantalla amable", async () => {
    stubFetch(429);
    render(await StaffSharePage(params("x")));
    expect(screen.getByText(/Demasiados intentos/)).toBeInTheDocument();

    stubFetch(500);
    render(await StaffSharePage(params("x")));
    expect(screen.getAllByText(/No pudimos cargar el croquis/)).toHaveLength(1);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("red")));
    render(await StaffSharePage(params("x")));
    expect(screen.getAllByText(/No pudimos cargar el croquis/)).toHaveLength(2);
  });
});
