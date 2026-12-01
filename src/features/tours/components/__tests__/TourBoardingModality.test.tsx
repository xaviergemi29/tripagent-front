import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TourForm } from "../TourForm";

// Regresión (2026-11-15): con el React Compiler, `watch("transportModality")` quedaba memorizado
// y al elegir "Hiking" la sección de abordaje no cambiaba. Ahora usa `useWatch`. Desde el
// 2026-12-01 la modalidad se elige en el Paso 1 y adapta cupo, Paso 2 y resumen.

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../hooks/useTours", () => ({
  extractTourId: () => "t1",
  useCreateTour: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateTour: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUploadTourBrochure: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/settings/hooks/useAgency", () => ({ useAgency: () => ({ data: undefined }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const hikingRadio = () => screen.getByRole("radio", { name: /Hiking \/ Llegada independiente/ });
const transportRadio = () => screen.getByRole("radio", { name: /Tour con Transporte/ });

describe("TourForm: modalidad de transporte (Paso 1)", () => {
  it("al elegir 'Hiking' se oculta el staff, el cupo es de participantes y el Paso 2 es Punto de Encuentro", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    expect(screen.getByLabelText("Lugares bloqueados para staff")).toBeInTheDocument();

    await user.click(hikingRadio());

    expect(hikingRadio()).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByLabelText("Lugares bloqueados para staff")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Cupo máximo de participantes/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Paso 2: Punto de Encuentro/ })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Cupo máximo de participantes/), "20");
    expect(screen.getByText("20")).toBeInTheDocument(); // lugares disponibles = cupo completo
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));

    expect(await screen.findByText("2. Punto de Encuentro")).toBeInTheDocument();
    expect(screen.queryByText("2. Puntos de Abordaje")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Lugar de encuentro \/ Inicio de ruta/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Hora de cita/)).toBeInTheDocument();
  });

  it("respalda el staff al pasar a Hiking, conserva las paradas y restaura el staff al volver", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "20");
    await user.type(screen.getByLabelText("Lugares bloqueados para staff"), "2");
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    await user.type(screen.getByPlaceholderText("Ej. Oxxo Tec, Veracruz"), "Plaza Central");
    await user.click(screen.getByRole("button", { name: /Añadir Parada/ }));
    await user.click(screen.getByRole("button", { name: /Paso 1:/ }));

    await user.click(hikingRadio());
    expect(screen.getByRole("status")).toHaveTextContent(/recuperamos lo que habías capturado/);
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    // Un hiking también admite varias paradas: la segunda se conserva y se pueden añadir más.
    expect(screen.getAllByLabelText(/Lugar de encuentro/)).toHaveLength(1);
    expect(screen.getAllByLabelText(/Punto o referencia de parada/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Añadir Parada/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Paso 1:/ }));
    await user.click(transportRadio());
    expect(screen.getByLabelText("Lugares bloqueados para staff")).toHaveValue(2);
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    expect(screen.getAllByLabelText(/Punto o referencia de parada/)).toHaveLength(2);
  });

  it("en creación el staff inicia en 0 y el resumen de cupo usa color semántico", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    // El staff nunca arranca en 1 (el resumen de abajo prueba que es 0).
    expect(screen.getByLabelText("Lugares bloqueados para staff")).not.toHaveValue("1");

    await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "10");
    const summary = screen.getByText(/Lugares disponibles para venta al público/);
    // Con staff en 0 salen a la venta los 10 lugares.
    expect(summary).toHaveTextContent("10");
    expect(summary.closest("p")).toHaveClass("text-emerald-800");

    const staff = screen.getByLabelText("Lugares bloqueados para staff");
    await user.clear(staff);
    await user.type(staff, "10");
    expect(screen.getByText(/Lugares disponibles para venta al público/).closest("p")).toHaveClass(
      "text-red-700",
    );
  });

  it("los placeholders y el aviso cambian con la modalidad; el aviso solo recuerda lo respaldado", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    expect(
      screen.getByPlaceholderText("Ej. Expedición Huasteca Potosina 3 Días"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sin vehículo ni asientos asignados/)).not.toBeInTheDocument();

    await user.click(hikingRadio());
    expect(screen.getByPlaceholderText("Ej. Ascenso al Cofre de Perote")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Ruta guiada de senderismo/)).toBeInTheDocument();
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent(
      "Sin vehículo ni asientos asignados. Todos los lugares del cupo salen a la venta.",
    );
    expect(notice).not.toHaveTextContent("recuperamos");

    await user.type(screen.getByLabelText(/Cupo máximo de participantes/), "12");
    expect(screen.getByText(/Lugares disponibles para venta al público/)).toHaveTextContent("12");

    await user.click(transportRadio());
    expect(
      screen.getByPlaceholderText("Ej. Expedición Huasteca Potosina 3 Días"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sin vehículo ni asientos asignados/)).not.toBeInTheDocument();
  });

  it("la fecha de regreso no permite elegir un día anterior a la salida", () => {
    render(<TourForm />);
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    expect(screen.getByLabelText(/Fecha de Regreso/)).toHaveAttribute("min", "2027-02-14");
  });

  it("en celular el Stepper indica 'Paso X de 4' y avanza con el wizard", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "20");
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    expect(await screen.findByText("Paso 2 de 4")).toBeInTheDocument();
  });

  it("Paso 2: etiquetas de transporte con asterisco, cabecera por parada y borrado seguro", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "20");
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));

    expect(await screen.findByLabelText(/Punto o referencia de parada \*/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Hora de salida \*/)).toBeInTheDocument();
    expect(screen.queryByText("Parada 1")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Añadir Parada/ }));
    expect(screen.getByText("Parada 1")).toBeInTheDocument();
    expect(screen.getByText("Parada 2")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Ej. Plaza Cristal, Xalapa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar parada 2" })).toHaveClass("h-9", "w-9");
  });

  it("Paso 2 en Hiking: etiquetas de encuentro, hora de cita y micro-ayuda", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.click(hikingRadio());
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Ascenso al Cofre de Perote");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Cupo máximo de participantes/), "15");
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));

    expect(
      await screen.findByLabelText(/Lugar de encuentro \/ Inicio de ruta \*/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Hora de cita \*/)).toBeInTheDocument();
    expect(
      screen.getByText(/aparecerán en el folleto público y en el pase de tus participantes/),
    ).toBeInTheDocument();
  });

  it("Limpiar formulario pide confirmación cuando ya se capturaron datos en el Paso 2", async () => {
    const user = userEvent.setup();
    render(<TourForm />);
    await user.type(screen.getByLabelText(/Nombre del Tour/), "Cascadas de Cuetzalan");
    fireEvent.change(screen.getByLabelText(/Fecha de Salida/), { target: { value: "2027-02-14" } });
    await user.type(screen.getByLabelText(/Capacidad total de la unidad/), "20");
    await user.click(screen.getByRole("button", { name: /Siguiente/ }));
    await user.type(await screen.findByPlaceholderText("Ej. Oxxo Tec, Veracruz"), "Plaza Central");

    await user.click(screen.getByRole("button", { name: "Limpiar formulario" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByPlaceholderText("Ej. Oxxo Tec, Veracruz")).toHaveValue("Plaza Central");

    await user.click(screen.getByRole("button", { name: "Limpiar formulario" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Limpiar formulario",
      }),
    );
    expect(screen.getByLabelText(/Nombre del Tour/)).toHaveValue("");
  });
});
