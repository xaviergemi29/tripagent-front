import { formatPickupTime } from "@/shared/utils/tour-date.util";
import { ENROLLMENT_SELECT_CLASS } from "./EnrollmentField";

export interface EnrollmentBoardingPoint {
  /** Lo que se envía a la API: el id del punto o, si no lo tiene, su ubicación. */
  value: string;
  location: string;
  time: string;
}

export const formatBoardingPointOption = (point: EnrollmentBoardingPoint): string =>
  `${point.location} · ${formatPickupTime(point.time)}`;

/** Selector nativo de punto de abordaje (titular y acompañantes). */
export function EnrollmentBoardingSelect({
  id,
  points,
  disabled,
  invalid,
  ...rest
}: {
  id: string;
  points: EnrollmentBoardingPoint[];
  disabled: boolean;
  invalid: boolean;
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      id={id}
      disabled={disabled}
      aria-invalid={invalid}
      className={`${ENROLLMENT_SELECT_CLASS} ${invalid ? "border-red-400" : ""}`}
      {...rest}
    >
      <option value="">Elige un punto de abordaje</option>
      {points.map((point) => (
        <option key={point.value} value={point.value}>
          {formatBoardingPointOption(point)}
        </option>
      ))}
    </select>
  );
}
