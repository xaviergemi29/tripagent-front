// @vitest-environment node
// En jsdom `window.location.replace` no se puede espiar; en node se simula `window` completo.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { MutationObserver } from "@tanstack/react-query";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
const queryClient = new QueryClient();
const clear = vi.spyOn(queryClient, "clear");
const replace = vi.fn();

vi.mock("@/lib/api-client", () => ({ apiClient: { post: (...args: unknown[]) => post(...args) } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
// El hook solo necesita el QueryClient y la mutación: se ejecuta con el ciclo real de TanStack Query.
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueryClient: () => queryClient,
    useMutation: (options: ConstructorParameters<typeof actual.MutationObserver>[1]) =>
      new actual.MutationObserver(queryClient, options),
  };
});

import { useLogout } from "../useAuth";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { location: { replace } });
});
afterEach(() => vi.unstubAllGlobals());

// El hook corre compilado con el React Compiler: necesita un render real (aquí, en servidor).
const runLogout = async () => {
  let observer: MutationObserver<void, unknown, void, unknown> | undefined;
  const Probe = () => {
    observer = useLogout() as unknown as MutationObserver<void, unknown, void, unknown>;
    return null;
  };
  renderToString(createElement(Probe));
  await observer!.mutate().catch(() => undefined);
};

describe("useLogout", () => {
  it("logout exitoso: POST /auth/logout, limpia la caché y navega a /login", async () => {
    post.mockResolvedValueOnce(undefined);
    await runLogout();
    expect(post).toHaveBeenCalledWith("/auth/logout");
    expect(clear).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("la API falla: limpia la caché y navega a /login?expired=true", async () => {
    post.mockRejectedValueOnce({ status: 500, message: "Error interno del servidor" });
    await runLogout();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/login?expired=true");
  });

  it("la API tarda (timeout de axios): mismo fallback, sin quedarse en la página privada", async () => {
    post.mockRejectedValueOnce({ status: 0, message: "timeout of 10000ms exceeded" });
    await runLogout();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/login?expired=true");
  });
});
