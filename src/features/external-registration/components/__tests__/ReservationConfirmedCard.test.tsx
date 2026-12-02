import { render, screen } from "@testing-library/react";
import { ReservationConfirmedCard } from "../booking-success/ReservationConfirmedCard";

const ID = "a107c6c3-f5ef-4324-912b-bd287a191bef";

describe("ReservationConfirmedCard: punto de abordaje", () => {
  it("muestra ubicación y hora resueltas por la API, nunca el id guardado", () => {
    render(
      <ReservationConfirmedCard
        hasAdvancePayment
        passengers={[
          {
            name: "Argelia Burgos",
            isTitular: true,
            boardingPoint: ID,
            boardingPointDetails: { location: "Terminal Xalapa", time: "06:00" },
          },
        ]}
      />,
    );
    expect(screen.getByText("Terminal Xalapa")).toBeInTheDocument();
    expect(screen.getByText("6:00 AM")).toBeInTheDocument();
    expect(screen.queryByText(ID)).not.toBeInTheDocument();
  });

  it("sin detalles usa el formato anterior «ubicación (hora)»", () => {
    render(
      <ReservationConfirmedCard
        hasAdvancePayment
        passengers={[{ name: "Ana", isTitular: true, boardingPoint: "Plaza (06:00)" }]}
      />,
    );
    expect(screen.getByText("Plaza")).toBeInTheDocument();
  });
});
