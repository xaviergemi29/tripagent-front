import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  DASHBOARD_FILTER_LABELS,
  PAYMENT_FILTER_OPTIONS,
  REGISTRATION_FILTER_OPTIONS,
  SEAT_FILTER_OPTIONS,
  type DashboardFilterOption,
} from "@/features/tour-dashboard/constants/dashboard-filters";

interface MobileFiltersProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  paymentFilter: string;
  onPaymentFilterChange: (val: string) => void;
  formFilter: string;
  onFormFilterChange: (val: string) => void;
  seatFilter: string;
  onSeatFilterChange: (val: string) => void;
  /** El tour usa asientos: sin transporte no se ofrece el filtro de asientos. */
  requiresSeats?: boolean;
}

const SELECT_CLASS =
  "h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 text-base text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm";

function FilterSelect({
  label,
  value,
  options,
  onChange,
  className,
}: {
  className?: string;
  label: string;
  value: string;
  options: readonly DashboardFilterOption<string>[];
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(SELECT_CLASS, className)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Filtros de la lista de pasajeros (celular): mismas opciones y orden que en escritorio. */
export function MobileFilters({
  searchQuery,
  onSearchChange,
  paymentFilter,
  onPaymentFilterChange,
  formFilter,
  onFormFilterChange,
  seatFilter,
  onSeatFilterChange,
  requiresSeats = true,
}: MobileFiltersProps) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <Input
          type="text"
          aria-label={DASHBOARD_FILTER_LABELS.search}
          placeholder="Buscar viajero o teléfono..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-11 rounded-xl border-slate-200 bg-white pr-11 pl-9 text-base sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Borrar búsqueda"
            className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Dos columnas: con `text-base` (sin zoom en iOS) tres selectores no caben a 360 px. */}
      <div className="grid grid-cols-2 gap-2">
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
            className="col-span-2"
          />
        )}
      </div>
    </div>
  );
}
