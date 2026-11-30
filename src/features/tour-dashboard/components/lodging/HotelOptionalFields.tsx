import type { UseFormRegisterReturn } from "react-hook-form";
import { PhoneField } from "@/components/shared/PhoneField";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LODGING_LIMITS } from "@/shared/constants/domain.constants";
import type { PhoneCountry } from "@/shared/utils/phone.util";

interface HotelOptionalFieldsProps {
  idPrefix: string;
  disabled: boolean;
  phone: {
    registration: UseFormRegisterReturn;
    country: PhoneCountry;
    onCountryChange: (country: PhoneCountry) => void;
    error?: string;
  };
  checkIn: { registration: UseFormRegisterReturn; error?: string };
  stay: { registration: UseFormRegisterReturn; error?: string };
}

const FieldError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="text-xs font-medium text-red-600">
      {message}
    </p>
  ) : null;

const inputClass =
  "h-11 w-full rounded-xl border-slate-200 px-3.5 text-base text-slate-900 placeholder:text-slate-400";

/** Teléfono, horarios y fechas del hotel: todos opcionales (registro y edición del hotel). */
export function HotelOptionalFields({
  idPrefix,
  disabled,
  phone,
  checkIn,
  stay,
}: HotelOptionalFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-phone`} className="text-sm font-medium text-slate-700">
          WhatsApp / Teléfono del hotel{" "}
          <span className="font-normal text-slate-400">(opcional)</span>
        </Label>
        <PhoneField
          id={`${idPrefix}-phone`}
          registration={phone.registration}
          country={phone.country}
          onCountryChange={phone.onCountryChange}
          placeholder="Ej. 2281422143"
          disabled={disabled}
          invalid={Boolean(phone.error)}
          inputClassName="h-11 text-base"
        />
        <FieldError message={phone.error} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-checkin`} className="text-sm font-medium text-slate-700">
          Horario Check-in / Check-out{" "}
          <span className="font-normal text-slate-400">(opcional)</span>
        </Label>
        <Input
          id={`${idPrefix}-checkin`}
          type="text"
          autoComplete="off"
          maxLength={LODGING_LIMITS.hotelNotesMax}
          placeholder="Ej. Check-in 15:00 · Check-out 12:00"
          disabled={disabled}
          aria-invalid={Boolean(checkIn.error) || undefined}
          className={inputClass}
          {...checkIn.registration}
        />
        <FieldError message={checkIn.error} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-stay`} className="text-sm font-medium text-slate-700">
          Fechas o noches en este hotel{" "}
          <span className="font-normal text-slate-400">(opcional)</span>
        </Label>
        <Input
          id={`${idPrefix}-stay`}
          type="text"
          autoComplete="off"
          maxLength={LODGING_LIMITS.hotelNotesMax}
          placeholder="Ej. Noche del 14 al 15 nov"
          disabled={disabled}
          aria-invalid={Boolean(stay.error) || undefined}
          className={inputClass}
          {...stay.registration}
        />
        <FieldError message={stay.error} />
      </div>
    </div>
  );
}
