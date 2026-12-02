import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StaffShareBoard } from "../components/StaffShareBoard";
import { describeMissingPassengers } from "../components/StaffBoardingProgress";
import { buildPayload, parsedPayload } from "./staff-share.fixtures";

const onToggle = vi.fn();
beforeEach(() => vi.clearAllMocks());

const renderBoard = (overrides: Record<string, unknown> = {}, isLinkGone = false) =>
  render(
    <StaffShareBoard
      data={parsedPayload(overrides)}
      isLinkGone={isLinkGone}
      onToggleBoarding={onToggle}
    />,
  );

const inProgress = { tour: { ...buildPayload().tour, temporalStatus: "EN CURSO" } };

describe("StaffShareBoard: progreso y vista inicial", () => {
  it("PRÓXIMO abre el croquis del vehículo; EN CURSO, el pase de lista", () => {
    const { unmount } = renderBoard();
    expect(screen.getByRole("tab", { name: "Croquis del vehículo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    unmount();
    renderBoard(inProgress);
    expect(screen.getByRole("tab", { name: "Pase de lista" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("button", { name: /^Faltan \(3\)/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("muestra el progreso con singular y plural correctos", () => {
    renderBoard();
    expect(screen.getByText("Abordados: 0 de 3")).toBeInTheDocument();
    expect(screen.getByText("Faltan 3 pasajeros por abordar")).toBeInTheDocument();
    expect(describeMissingPassengers(1)).toBe("Falta 1 pasajero por abordar");
    expect(describeMissingPassengers(0)).toBe("¡Todos los pasajeros abordaron!");
    expect(screen.getByText(/Actualización automática cada 15 s/)).toBeInTheDocument();
  });

  it("sin vehículo avisa y solo hay pase de lista", () => {
    renderBoard({ vehicle: null });
    expect(screen.getByRole("note")).toHaveTextContent(/no tiene vehículo/);
    expect(screen.queryByRole("tab", { name: "Croquis del vehículo" })).not.toBeInTheDocument();
  });

  it("con menores muestra el aviso legal y la etiqueta 'Menor'", () => {
    const base = buildPayload();
    renderBoard({
      ...inProgress,
      hasMinors: true,
      passengers: base.passengers.map((p: Record<string, unknown>, i: number) => ({
        ...p,
        isMinor: i === 0,
      })),
    });
    expect(screen.getByRole("note", { name: "Reserva con menor de edad" })).toHaveTextContent(
      "fracción X Ter",
    );
    expect(screen.getAllByText("Menor")).toHaveLength(1);
  });
});

describe("StaffShareBoard: filtros globales compartidos", () => {
  it("el punto de abordaje filtra la lista y atenúa el croquis", async () => {
    const user = userEvent.setup();
    renderBoard(inProgress);
    const points = screen.getByRole("group", { name: "Filtrar por punto de abordaje" });

    await user.click(
      within(points).getByRole("button", { name: /P2 · Plaza Cristal \(6:30 AM\)/ }),
    );
    expect(screen.getByText("Luis Pérez Soto")).toBeInTheDocument();
    expect(screen.queryByText("Marta Gómez")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Faltan \(1\)/ })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Croquis del vehículo" }));
    expect(screen.getByRole("button", { name: /Asiento 2: Ana/ }).className).toContain(
      "opacity-25",
    );
    expect(screen.getByRole("button", { name: /Asiento 10: Luis/ }).className).not.toContain(
      "opacity-25",
    );
  });

  it("busca por pasajero, titular o asiento y se limpia con ✕", async () => {
    const user = userEvent.setup();
    renderBoard(inProgress);
    const search = screen.getByLabelText("Buscar por pasajero, titular o asiento");

    await user.type(search, "marta");
    expect(screen.getByText("Marta Gómez")).toBeInTheDocument();
    expect(screen.queryByText("Luis Pérez Soto")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "10");
    expect(screen.getByText("Luis Pérez Soto")).toBeInTheDocument();
    expect(screen.queryByText("Marta Gómez")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(search).toHaveValue("");
    expect(screen.getByText("Marta Gómez")).toBeInTheDocument();
  });

  it("el asiento de la tarjeta lleva al croquis y lo resalta", async () => {
    const user = userEvent.setup();
    renderBoard(inProgress);
    await user.click(
      screen.getByRole("button", { name: "Ver asiento 10 en el croquis del vehículo" }),
    );

    expect(screen.getByRole("tab", { name: "Croquis del vehículo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("button", { name: /Asiento 10: Luis/ })).toHaveAttribute(
      "data-seat-focused",
      "true",
    );
  });
});

describe("StaffShareBoard: StaffPassengerCard", () => {
  it("muestra grupo, estado de cuenta y punto de abordaje", () => {
    renderBoard({ ...inProgress });
    const ana = screen.getByText("Ana Torres Ruiz", { selector: "span" }).closest("li")!;
    expect(ana).toHaveTextContent("Titular · Grupo de 2");
    expect(ana).toHaveTextContent("Anticipo cubierto · Debe $500.00 MXN");
    expect(ana).toHaveTextContent("[P1] Terminal CAXA · 6:00 AM");

    const luis = screen.getByText("Luis Pérez Soto").closest("li")!;
    expect(luis).toHaveTextContent("Acompañante de Ana Torres Ruiz");
    expect(luis).toHaveTextContent("Pendiente de anticipo · Debe $1,500.00 MXN");

    expect(screen.getByText("Marta Gómez").closest("li")).toHaveTextContent(
      "Pendiente de anticipo",
    );
  });

  it("un saldo de $0 es 'Liquidado'", () => {
    const base = buildPayload();
    renderBoard({
      ...inProgress,
      passengers: base.passengers.map((p: Record<string, unknown>) => ({
        ...p,
        bookingBalance: 0,
      })),
    });
    expect(screen.getAllByText("Liquidado")).toHaveLength(3);
  });

  it("sin teléfono propio contacta al titular; con teléfono, al pasajero", () => {
    renderBoard(inProgress);
    const luis = screen.getByText("Luis Pérez Soto").closest("li")!;
    expect(within(luis).getByRole("link", { name: /Llamar titular/ })).toHaveAttribute(
      "href",
      "tel:+522281110000",
    );
    const wa = within(luis).getByRole("link", { name: /WhatsApp titular/ });
    expect(wa.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/522281110000\?text=/);
    expect(decodeURIComponent(wa.getAttribute("href")!)).toContain("*Zacatlán de las manzanas*");

    const marta = screen.getByText("Marta Gómez").closest("li")!;
    expect(within(marta).getByRole("link", { name: "Llamar a Marta Gómez" })).toHaveAttribute(
      "href",
      "tel:+522289990000",
    );
  });

  it("marcar abordaje avisa al contenedor con la fila y el nuevo estado", async () => {
    const user = userEvent.setup();
    renderBoard(inProgress);
    await user.click(screen.getByRole("button", { name: "Marcar abordaje de Marta Gómez" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle.mock.calls[0][0].passenger.boardingKey).toBe("key-marta");
    expect(onToggle.mock.calls[0][1]).toBe(true);
  });

  it("un abordado muestra 'Abordó · hora' y pasa a Abordados", async () => {
    const user = userEvent.setup();
    const base = buildPayload();
    renderBoard({
      ...inProgress,
      passengers: base.passengers.map((p: Record<string, unknown>, i: number) =>
        i === 1 ? { ...p, boardedAt: "2026-12-14T12:30:00.000Z" } : p,
      ),
    });
    expect(screen.getByText("Abordados: 1 de 3")).toBeInTheDocument();
    expect(screen.getByText("Faltan 2 pasajeros por abordar")).toBeInTheDocument();
    expect(screen.queryByText(/Abordó · /)).not.toBeInTheDocument(); // oculto en "Faltan"
    await user.click(screen.getByRole("button", { name: /^Abordados \(1\)/ }));
    expect(screen.getByText(/Abordó · 6:30 AM/)).toBeInTheDocument();
  });

  it("ordena 'Por grupo' juntando a titular y acompañantes", async () => {
    const user = userEvent.setup();
    renderBoard({ ...inProgress });
    await user.click(screen.getByRole("button", { name: "Por grupo" }));
    const names = screen.getAllByRole("listitem").map((li) => li.getAttribute("data-boarding-key"));
    expect(names).toEqual(["key-ana", "key-luis", "key-marta"]);
  });
});

describe("StaffShareBoard: enlace reemplazado (404) y solo consulta", () => {
  it("avisa en ámbar y deshabilita el abordaje", () => {
    renderBoard(inProgress, true);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Este enlace ya venció o fue reemplazado por uno nuevo. Pide el enlace actualizado a la agencia para seguir pasando lista.",
    );
    expect(screen.getByRole("button", { name: "Marcar abordaje de Marta Gómez" })).toBeDisabled();
  });

  it("sin canMarkBoarding explica el motivo", () => {
    renderBoard({ ...inProgress, canMarkBoarding: false });
    expect(screen.getByRole("note")).toHaveTextContent(/pausó los cambios/);
    expect(
      screen.getByRole("button", { name: "Marcar abordaje de Ana Torres Ruiz" }),
    ).toBeDisabled();
  });
});

describe("StaffShareBoard: croquis", () => {
  it("tocar un asiento ocupado abre el detalle con contacto y abordaje", async () => {
    const user = userEvent.setup();
    renderBoard();
    await user.click(screen.getByRole("button", { name: /Asiento 10: Luis/ }));

    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Asiento 10")).toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: /Llamar titular/ })).toBeInTheDocument();
    await user.click(
      within(sheet).getByRole("button", { name: "Marcar abordaje de Luis Pérez Soto" }),
    );
    expect(onToggle.mock.calls[0][0].passenger.boardingKey).toBe("key-luis");
  });

  it("marca con check a quien ya abordó", () => {
    const base = buildPayload();
    renderBoard({
      passengers: base.passengers.map((p: Record<string, unknown>, i: number) =>
        i === 1 ? { ...p, boardedAt: "2026-12-14T12:30:00.000Z" } : p,
      ),
    });
    expect(
      screen.getByRole("button", { name: "Asiento 2: Ana Torres Ruiz, ya abordó" }),
    ).toBeInTheDocument();
  });
});
