import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditTravelerDrawer } from "../EditTravelerDrawer";

// Como en /travelers: el drawer empieza cerrado y se abre con un viajero. Debe cargar sus datos y
// enviar lo editado (no los valores con los que se abrió).

const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));

const update = vi.fn<(...args: unknown[]) => Promise<object>>(async () => ({}));
vi.mock("../../hooks/useTravelers", () => ({
  useUpdateTraveler: () => ({ mutateAsync: update, isPending: false }),
}));

const traveler = {
  id: "v1",
  fullName: "Ana Torres",
  whatsappPhone: "2281234567",
  email: "ana@correo.mx",
  emergencyContactName: "Luis Torres",
  emergencyContactPhone: "2281112222",
  birthDate: "1990-05-29",
} as never;

describe("EditTravelerDrawer", () => {
  it("carga el viajero al abrir y guarda lo editado", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <EditTravelerDrawer traveler={null} isOpen={false} onClose={vi.fn()} />,
    );
    rerender(<EditTravelerDrawer traveler={traveler} isOpen onClose={vi.fn()} />);

    const name = await screen.findByDisplayValue("Ana Torres");
    await user.clear(name);
    await user.type(name, "Ana María Torres");
    // Sin campo de notas médicas (LFPDPPP, 2026-11-22).
    expect(screen.queryByPlaceholderText(/penicilina/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));

    expect(update).toHaveBeenCalledWith({
      travelerId: "v1",
      travelerData: expect.objectContaining({
        fullName: "Ana María Torres",
        // El número guardado en 10 dígitos se envía en E.164 y confirma su país.
        whatsappPhone: "+522281234567",
        whatsappCountry: "MX",
        emergencyContactPhone: "+522281112222",
        emergencyContactCountry: "MX",
      }),
    });
  });

  it("al cerrar y abrir otro viajero carga sus datos, no los editados del anterior", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <EditTravelerDrawer traveler={traveler} isOpen onClose={vi.fn()} />,
    );
    await user.type(await screen.findByDisplayValue("Ana Torres"), " (sin guardar)");

    const other = { ...(traveler as object), id: "v2", fullName: "Beto Ruiz" } as never;
    rerender(<EditTravelerDrawer traveler={traveler} isOpen={false} onClose={vi.fn()} />);
    rerender(<EditTravelerDrawer traveler={other} isOpen onClose={vi.fn()} />);

    expect(await screen.findByDisplayValue("Beto Ruiz")).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/sin guardar/)).not.toBeInTheDocument();
  });

  it("cancelar descarta lo no guardado: reabrir al mismo viajero muestra sus datos", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(
      <EditTravelerDrawer traveler={traveler} isOpen onClose={onClose} />,
    );
    await user.type(await screen.findByDisplayValue("Ana Torres"), " (sin guardar)");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledOnce();

    rerender(<EditTravelerDrawer traveler={traveler} isOpen={false} onClose={onClose} />);
    rerender(<EditTravelerDrawer traveler={traveler} isOpen onClose={onClose} />);

    expect(await screen.findByDisplayValue("Ana Torres")).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/sin guardar/)).not.toBeInTheDocument();
  });

  it("si la API rechaza (WhatsApp duplicado), sigue abierto y el error no queda sin manejar", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    update.mockRejectedValueOnce(new Error("Ya existe un viajero registrado con ese WhatsApp"));
    render(<EditTravelerDrawer traveler={traveler} isOpen onClose={onClose} />);
    await screen.findByDisplayValue("Ana Torres");

    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));

    expect(update).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Ana Torres")).toBeInTheDocument();
  });

  it("menor: cambia las etiquetas y oculta el correo", async () => {
    const user = userEvent.setup();
    render(<EditTravelerDrawer traveler={traveler} isOpen onClose={vi.fn()} />);
    await screen.findByDisplayValue("Ana Torres");

    await user.click(screen.getByRole("button", { name: /Niño/ }));

    expect(screen.getByText("Nombre Completo del Menor *")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("correo@ejemplo.com")).not.toBeInTheDocument();
  });

  it("birthDate de menor: abre en Niño, sin correo, y guarda sin correo ni WhatsApp", async () => {
    update.mockClear();
    const user = userEvent.setup();
    const kid = {
      ...(traveler as object),
      id: "v3",
      fullName: "Sofía Torres",
      email: "",
      whatsappPhone: "",
      birthDate: "2020-01-15",
    } as never;
    render(<EditTravelerDrawer traveler={kid} isOpen onClose={vi.fn()} />);
    await screen.findByDisplayValue("Sofía Torres");
    expect(screen.getByText("Nombre Completo del Menor *")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("correo@ejemplo.com")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));
    expect(update).toHaveBeenCalledOnce();
  });

  it("adulto (18+) o sin birthDate: abre en Adulto y exige WhatsApp", async () => {
    const user = userEvent.setup();
    const noDate = {
      ...(traveler as object),
      id: "v4",
      birthDate: null,
      whatsappPhone: "",
    } as never;
    render(<EditTravelerDrawer traveler={noDate} isOpen onClose={vi.fn()} />);
    expect(await screen.findByLabelText("Correo electrónico (opcional)")).toBeInTheDocument();
    expect(screen.queryByText("Nombre Completo del Menor *")).not.toBeInTheDocument();
    update.mockClear();
    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));
    expect(update).not.toHaveBeenCalled();
  });

  it("capturar una fecha de menor cambia a Niño; si ya eligió a mano, no la cambia", async () => {
    const user = userEvent.setup();
    const noDate = { ...(traveler as object), id: "v5", birthDate: null } as never;
    const { container } = render(<EditTravelerDrawer traveler={noDate} isOpen onClose={vi.fn()} />);
    await screen.findByDisplayValue("Ana Torres");
    const input = document.getElementById("edit-traveler-birthdate") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "2020-01-15" } });
    expect(await screen.findByText("Nombre Completo del Menor *")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Adulto/ }));
    fireEvent.change(input, { target: { value: "2019-01-15" } });
    expect(screen.queryByText("Nombre Completo del Menor *")).not.toBeInTheDocument();
    expect(container).toBeTruthy();
  });

  it("adulto: el correo es opcional; vaciarlo lo envía como null", async () => {
    update.mockClear();
    const user = userEvent.setup();
    render(<EditTravelerDrawer traveler={traveler} isOpen onClose={vi.fn()} />);
    expect(await screen.findByLabelText("Correo electrónico (opcional)")).toBeInTheDocument();
    await user.clear(screen.getByDisplayValue("ana@correo.mx"));
    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));
    expect(update).toHaveBeenCalledWith({
      travelerId: "v1",
      travelerData: expect.objectContaining({ email: null }),
    });
  });

  it("adulto: un correo con formato inválido no se guarda", async () => {
    update.mockClear();
    const user = userEvent.setup();
    render(<EditTravelerDrawer traveler={traveler} isOpen onClose={vi.fn()} />);
    const email = await screen.findByDisplayValue("ana@correo.mx");
    await user.clear(email);
    await user.type(email, "ana@");
    await user.click(screen.getByRole("button", { name: /Guardar Cambios/ }));
    expect(await screen.findByText("Correo electrónico inválido")).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it("'Guardar Cambios' siempre está activo: con campos pendientes marca el error, avisa y se corrige en vivo (OBS-040)", async () => {
    const user = userEvent.setup();
    update.mockClear();
    toastError.mockClear();
    // Registro del apartado rápido: sin fecha de nacimiento.
    const incomplete = { ...(traveler as object), birthDate: "" } as never;
    render(<EditTravelerDrawer traveler={incomplete} isOpen onClose={vi.fn()} />);
    await screen.findByDisplayValue("Ana Torres");

    // Sin errores al abrir y con el botón habilitado.
    expect(screen.queryByText(/fecha de nacimiento/i, { selector: "p" })).not.toBeInTheDocument();
    const save = screen.getByRole("button", { name: /Guardar Cambios/ });
    expect(save).toBeEnabled();

    await user.click(save);
    expect(update).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      "Revisa los datos del viajero",
      expect.objectContaining({ description: expect.any(String) }),
    );
    const error = await screen.findByRole("alert");
    expect(error).toBeInTheDocument();
    expect(save).toBeEnabled();

    // Al corregir el campo, el error desaparece en vivo.
    const birth = screen.getByLabelText(/Fecha de Nacimiento/);
    await user.type(birth, "1990-05-29");
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
