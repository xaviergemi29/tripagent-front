import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TourDateRange } from "../TourDateRange";
import { formatLocalDate } from "@/shared/utils/tour-date.util";
import { formatTourDurationBadge } from "@/features/tours/utils/tour-summary.util";

describe("TourDateRange", () => {
  it("tour de varios días: salida → regreso y la duración en días y noches", () => {
    render(<TourDateRange departureDateTime="2026-12-04T00:00:00.000Z" returnDate="2026-12-06" />);
    expect(screen.getByText("Regreso:")).toBeInTheDocument();
    expect(
      screen.getByText(formatLocalDate("2026-12-06", { withYear: true }), { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 días · 2 noches")).toBeInTheDocument();
    expect(screen.getAllByText(/2026/)).toHaveLength(2);
    // Dato informativo: píldora neutra, no índigo (no parece un botón o filtro).
    const badge = screen.getByText("3 días · 2 noches");
    expect(badge).toHaveClass("bg-slate-100", "text-slate-700");
    expect(badge.className).not.toMatch(/indigo/);
  });

  it("tour de un día: solo salida y 'Ida y vuelta el mismo día'", () => {
    render(<TourDateRange departureDateTime="2026-12-04" returnDate="2026-12-04" />);
    expect(screen.queryByText("Regreso:")).not.toBeInTheDocument();
    expect(screen.getByText("Ida y vuelta el mismo día")).toBeInTheDocument();
    expect(screen.queryByText(/0 noches/)).not.toBeInTheDocument();
  });

  it("tour anterior sin regreso: solo salida, sin duración", () => {
    render(<TourDateRange departureDateTime="2026-12-04" returnDate={null} />);
    expect(
      screen.getByText(formatLocalDate("2026-12-04", { withYear: true }), { exact: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Regreso:")).not.toBeInTheDocument();
    expect(screen.queryByText(/día/)).not.toBeInTheDocument();
  });

  it("singular de noche", () => {
    expect(formatTourDurationBadge({ days: 2, nights: 1, label: "" })).toBe("2 días · 1 noche");
  });
});
