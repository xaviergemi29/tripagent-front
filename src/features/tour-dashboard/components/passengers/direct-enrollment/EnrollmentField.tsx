import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { FormFieldError } from "@/features/external-registration/components/FormFieldError";
import { cn } from "@/lib/utils";

interface EnrollmentFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}

/** Etiqueta permanente + control + error: la estructura de todos los campos de la inscripción. */
export function EnrollmentField({
  id,
  label,
  error,
  hint,
  children,
  className,
}: EnrollmentFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {label}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <FormFieldError>{error}</FormFieldError>}
    </div>
  );
}

export const ENROLLMENT_INPUT_CLASS = "h-11 text-base sm:text-sm";

export const ENROLLMENT_SELECT_CLASS =
  "h-11 w-full min-w-0 rounded-lg border pr-9 border-slate-300 bg-white px-3 text-base text-slate-900 sm:text-sm focus-visible:border-indigo-600 focus-visible:ring-3 focus-visible:ring-indigo-600/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-slate-100";
