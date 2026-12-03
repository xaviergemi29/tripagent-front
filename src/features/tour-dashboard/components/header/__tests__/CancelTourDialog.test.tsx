import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CancelTourDialog } from "../CancelTourDialog";

const cancelTour = vi.fn();
let isPending = false;
vi.mock("@/features/tour-dashboard/hooks/useTourDashboard", () => ({
  useCancelTour: () => ({ mutate: cancelTour, isPending }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  isPending = false;
});

type Props = Partial<React.ComponentProps<typeof CancelTourDialog>>;

const renderDialog = (props: Props = {}) =>
  render(
    <CancelTourDialog
      tourId="t1"
      tourTitle="Huasteca Potosina"
      activeBookings={2}
      collectedAmount={2500}
      refundableAmount={2500}
      retainedAmount={0}
      currency="MXN"
      open
      onOpenChange={() => {}}
      {...props}
    />,
  );

describe("CancelTourDialog", () => {
  it("encabezado claro y definitivo", () => {
    renderDialog();
    expect(
      screen.getByText(
        "«Huasteca Potosina» se cancelará de forma definitiva. Esta acción no se puede deshacer.",
      ),
    ).toBeInTheDocument();
  });

  it.each([
    [0, "No hay reservas activas en este tour."],
    [1, "Se cancelará 1 reserva activa sin cobrar penalización y se liberarán sus lugares."],
    [2, "Se cancelarán 2 reservas activas sin cobrar penalización y se liberarán sus lugares."],
  ])("concordancia con %i reservas activas", (activeBookings, text) => {
    renderDialog({ activeBookings });
    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
  });

  it("sin retenciones previas: devuelve todo lo abonado", () => {
    renderDialog();
    expect(screen.getByTestId("cancel-tour-refundable")).toHaveTextContent("$2,500.00 MXN");
    expect(
      screen.getByText(/Corresponde al total abonado por las reservas activas/),
    ).toBeInTheDocument();
  });

  it("Ana y Beto: muestra $2,000.00 y explica la retención de $500.00", () => {
    renderDialog({ collectedAmount: 2500, refundableAmount: 2000, retainedAmount: 500 });
    expect(screen.getByTestId("cancel-tour-refundable")).toHaveTextContent("$2,000.00 MXN");
    expect(
      screen.getByText(
        /De los \$2,500\.00 MXN cobrados, se conservan \$500\.00 MXN de retenciones por bajas anteriores\./,
      ),
    ).toBeInTheDocument();
  });

  it("sin devoluciones y con retenciones previas", () => {
    renderDialog({ collectedAmount: 500, refundableAmount: 0, retainedAmount: 500 });
    expect(screen.getByTestId("cancel-tour-refundable")).toHaveTextContent("$0.00 MXN");
    expect(
      screen.getByText(
        "No hay devoluciones pendientes: los $500.00 MXN cobrados corresponden a retenciones por bajas anteriores.",
      ),
    ).toBeInTheDocument();
  });

  it("sin devoluciones ni abonos", () => {
    renderDialog({ collectedAmount: 0, refundableAmount: 0, retainedAmount: 0 });
    expect(
      screen.getByText("No hay devoluciones pendientes porque aún no se han registrado abonos."),
    ).toBeInTheDocument();
  });

  it("envía el motivo elegido y la nota recortada", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole("radio", { name: /Motivos de seguridad/ }));
    await user.type(screen.getByLabelText(/Nota interna/), "  Cierre carretero  ");
    await user.click(screen.getByRole("button", { name: "Cancelar tour definitivamente" }));
    expect(cancelTour).toHaveBeenCalledWith(
      { tourId: "t1", reason: "SECURITY", note: "Cierre carretero" },
      expect.anything(),
    );
  });

  it("mientras envía: todo deshabilitado y no se puede cerrar", () => {
    isPending = true;
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });

    expect(screen.getByRole("button", { name: /Cancelando tour\.\.\./ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Volver" })).toBeDisabled();
    expect(screen.getByLabelText(/Nota interna/)).toBeDisabled();
    screen.getAllByRole("radio").forEach((radio) => expect(radio).toBeDisabled());
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
