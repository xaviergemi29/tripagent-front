"use client";

import { useState, type ChangeEvent } from "react";
import { cn } from "@/lib/utils";
import { getTodayInMexico } from "@/shared/utils/tour-date.util";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** Años que se ofrecen hacia atrás desde el actual (cubre a cualquier viajero). */
const YEARS_BACK = 110;

interface DateParts {
  day: string;
  month: string;
  year: string;
}

const EMPTY_PARTS: DateParts = { day: "", month: "", year: "" };

/** `YYYY-MM-DD` → día, mes y año sin ceros ("1990-05-09" → 9 / 5 / 1990). */
function splitDate(value: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return EMPTY_PARTS;
  return { year: match[1]!, month: String(Number(match[2])), day: String(Number(match[3])) };
}

/** Días del mes (febrero de un año bisiesto: 29). Sin año, febrero ofrece 29; sin mes, 31. */
function getDaysInMonth(month: string, year: string): number {
  if (!month) return 31;
  // Día 0 del mes siguiente = último día del mes (UTC para no depender de la zona del celular).
  return new Date(Date.UTC(Number(year || 2000), Number(month), 0)).getUTCDate();
}

/** Las tres partes completas → `YYYY-MM-DD`; incompletas → "" (el campo sigue pendiente). */
function composeDate({ day, month, year }: DateParts): string {
  if (!day || !month || !year) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

interface BirthDateSelectProps {
  /** `id` del selector del día: lo usa el `<Label htmlFor>` de "Fecha de Nacimiento". */
  id: string;
  /** `YYYY-MM-DD` o "" mientras falte alguna parte. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  /** Solo la fecha propia del titular sugiere el autocompletado del navegador (`bday-*`). */
  isOwnBirthDate?: boolean;
}

/**
 * Fecha de nacimiento con tres selectores grandes (Día / Mes / Año) en lugar de `<input type="date">`,
 * cuyo calendario nativo obliga a retroceder décadas mes por mes. Solo ofrece fechas reales (los días
 * dependen del mes y de los bisiestos); que no sea futura ni de un titular menor lo valida el schema.
 */
export function BirthDateSelect({
  id,
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  isOwnBirthDate = false,
}: BirthDateSelectProps) {
  const [parts, setParts] = useState<DateParts>(() => splitDate(value));
  // Último valor que este campo entregó: si el formulario trae otro (borrador, búsqueda por
  // WhatsApp), las partes se toman de él. Ajuste durante el render, sin efectos.
  const [emittedValue, setEmittedValue] = useState(value);
  if (value !== emittedValue) {
    setEmittedValue(value);
    setParts(splitDate(value));
  }

  const currentYear = Number(getTodayInMexico().slice(0, 4));
  const years = Array.from({ length: YEARS_BACK + 1 }, (_, index) => String(currentYear - index));
  const daysInMonth = getDaysInMonth(parts.month, parts.year);
  const days = Array.from({ length: daysInMonth }, (_, index) => String(index + 1));

  const update = (field: keyof DateParts) => (event: ChangeEvent<HTMLSelectElement>) => {
    const next = { ...parts, [field]: event.target.value };
    // Cambiar a un mes más corto (o a un febrero no bisiesto) deja el día sin elegir.
    if (Number(next.day) > getDaysInMonth(next.month, next.year)) next.day = "";
    const composed = composeDate(next);
    setParts(next);
    setEmittedValue(composed);
    onChange(composed);
  };

  const selectClassName = cn(
    "h-12 min-h-[48px] w-full rounded-lg border bg-white px-2.5 text-base text-slate-900 outline-none transition-colors",
    "focus-visible:border-indigo-600 focus-visible:ring-3 focus-visible:ring-indigo-600/20",
    "disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100/80 disabled:font-semibold disabled:text-slate-700",
    invalid ? "border-red-400" : "border-slate-300",
  );

  return (
    <div
      role="group"
      aria-label="Fecha de nacimiento"
      className="grid grid-cols-[1fr_1.5fr_1.2fr] gap-2"
    >
      <div className="space-y-1">
        <label htmlFor={id} className="block text-sm font-medium text-slate-600">
          Día
        </label>
        <select
          id={id}
          value={parts.day}
          onChange={update("day")}
          onBlur={onBlur}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          autoComplete={isOwnBirthDate ? "bday-day" : "off"}
          className={selectClassName}
        >
          <option value="">Día</option>
          {days.map((day) => (
            <option key={day} value={day}>
              {day}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-month`} className="block text-sm font-medium text-slate-600">
          Mes
        </label>
        <select
          id={`${id}-month`}
          value={parts.month}
          onChange={update("month")}
          onBlur={onBlur}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          autoComplete={isOwnBirthDate ? "bday-month" : "off"}
          className={selectClassName}
        >
          <option value="">Mes</option>
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={String(index + 1)}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-year`} className="block text-sm font-medium text-slate-600">
          Año
        </label>
        <select
          id={`${id}-year`}
          value={parts.year}
          onChange={update("year")}
          onBlur={onBlur}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          autoComplete={isOwnBirthDate ? "bday-year" : "off"}
          className={selectClassName}
        >
          <option value="">Año</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
