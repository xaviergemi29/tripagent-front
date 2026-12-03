"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type {
  PaymentFilter,
  RegistrationFilter,
  SeatFilter,
} from "@/features/tour-dashboard/components/passengers/DashboardTravelerTable";
import {
  DASHBOARD_FILTER_LABELS,
  PAYMENT_FILTER_OPTIONS,
  REGISTRATION_FILTER_OPTIONS,
  SEAT_FILTER_OPTIONS,
  type DashboardFilterOption,
} from "@/features/tour-dashboard/constants/dashboard-filters";

interface TravelersTableToolbarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  paymentFilter: PaymentFilter | string;
  onPaymentFilterChange: (val: PaymentFilter | string) => void;
  formFilter: RegistrationFilter | string;
  onFormFilterChange: (val: RegistrationFilter | string) => void;
  seatFilter: SeatFilter | string;
  onSeatFilterChange: (val: SeatFilter | string) => void;
  /** El tour usa asientos: sin transporte no se ofrece el filtro de asientos. */
  requiresSeats?: boolean;
}

const SELECT_CLASS =
  "h-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none";

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly DashboardFilterOption<string>[];
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      className={SELECT_CLASS}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Filtros de la lista de pasajeros (escritorio). Opciones en `constants/dashboard-filters`. */
export function TravelersTableToolbar({
  searchQuery,
  onSearchChange,
  paymentFilter,
  onPaymentFilterChange,
  formFilter,
  onFormFilterChange,
  seatFilter,
  onSeatFilterChange,
  requiresSeats = true,
}: TravelersTableToolbarProps) {
  return (
    <div className="flex flex-col items-start justify-between gap-4 rounded-xl border bg-white p-4 shadow-sm xl:flex-row xl:items-center">
      <div className="flex w-full flex-wrap gap-3 xl:w-auto">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <Input
            aria-label={DASHBOARD_FILTER_LABELS.search}
            placeholder="Buscar viajero o teléfono..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <FilterSelect
          label={DASHBOARD_FILTER_LABELS.payment}
          value={paymentFilter}
          options={PAYMENT_FILTER_OPTIONS}
          onChange={onPaymentFilterChange}
        />
        <FilterSelect
          label={DASHBOARD_FILTER_LABELS.registration}
          value={formFilter}
          options={REGISTRATION_FILTER_OPTIONS}
          onChange={onFormFilterChange}
        />
        {requiresSeats && (
          <FilterSelect
            label={DASHBOARD_FILTER_LABELS.seat}
            value={seatFilter}
            options={SEAT_FILTER_OPTIONS}
            onChange={onSeatFilterChange}
          />
        )}
      </div>
    </div>
  );
}
