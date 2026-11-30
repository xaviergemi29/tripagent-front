import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeHotel } from "../../../utils/__tests__/lodging.fixtures";

const mutate = vi.fn();
const reset = vi.fn();
let hookState: { isPending: boolean; error: unknown } = { isPending: false, error: null };
vi.mock("../../../hooks/useLodging", () => ({
  useUpdateLodgingHotel: () => ({ mutate, reset, ...hookState }),
}));

import { EditHotelModal } from "../EditHotelModal";

const hotel = makeHotel([], { phone: "+522281422143", checkInNotes: "Check-in 15:00" });

describe("EditHotelModal", () => {
  beforeEach(() => {
    mutate.mockReset();
    hookState = { isPending: false, error: null };
  });

  it("no se dibuja sin hotel", () => {
    render(<EditHotelModal hotel={null} onClose={vi.fn()} tourId="t1" />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("edita el nombre y conserva el resto", async () => {
    render(<EditHotelModal hotel={hotel} onClose={vi.fn()} tourId="t1" />);
    const name = screen.getByLabelText(/Nombre del hotel/);
    await userEvent.clear(name);
    await userEvent.type(name, "Hotel Nuevo");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(mutate).toHaveBeenCalledWith(
      {
        hotelId: "h1",
        name: "Hotel Nuevo",
        phone: "+522281422143",
        phoneCountry: "MX",
        checkInNotes: "Check-in 15:00",
        stayNotes: null,
      },
      expect.anything(),
    );
  });

  it("vaciar el teléfono lo limpia con null y sin país", async () => {
    render(<EditHotelModal hotel={hotel} onClose={vi.fn()} tourId="t1" />);
    await userEvent.clear(screen.getByLabelText("WhatsApp / Teléfono del hotel (opcional)"));
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(mutate.mock.calls[0]![0]).toMatchObject({ phone: null });
    expect(mutate.mock.calls[0]![0]).not.toHaveProperty("phoneCountry");
  });

  it("un teléfono inválido no envía", async () => {
    render(<EditHotelModal hotel={hotel} onClose={vi.fn()} tourId="t1" />);
    const phone = screen.getByLabelText("WhatsApp / Teléfono del hotel (opcional)");
    await userEvent.clear(phone);
    await userEvent.type(phone, "12");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(mutate).not.toHaveBeenCalled();
    expect(await screen.findByText(/Número incompleto o inválido/)).toBeInTheDocument();
  });

  it("muestra el 409 de nombre repetido junto al nombre", () => {
    hookState = {
      isPending: false,
      error: { status: 409, message: "Ya existe un hotel con ese nombre en este tour" },
    };
    render(<EditHotelModal hotel={hotel} onClose={vi.fn()} tourId="t1" />);
    expect(screen.getByText("Ya existe un hotel con ese nombre en este tour")).toBeInTheDocument();
  });

  it("muestra los issues de la API junto a su campo", () => {
    hookState = {
      isPending: false,
      error: {
        status: 400,
        message: "Datos inválidos",
        issues: [{ path: ["phone"], message: "Teléfono no válido" }],
      },
    };
    render(<EditHotelModal hotel={hotel} onClose={vi.fn()} tourId="t1" />);
    expect(screen.getByText("Teléfono no válido")).toBeInTheDocument();
  });
});
