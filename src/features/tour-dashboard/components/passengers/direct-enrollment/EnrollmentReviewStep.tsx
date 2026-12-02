"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { AlertTriangle } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { PASSENGER_TYPE, type Currency } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import { formatPickupTime } from "@/shared/utils/tour-date.util";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import { ENROLLMENT_SELECT_CLASS, EnrollmentField } from "./EnrollmentField";

export interface EnrollmentBoardingPoint {
  /** Lo que se envía a la API: el id del punto o, si no lo tiene, su ubicación. */
  value: string;
  location: string;
  time: string;
}

interface EnrollmentReviewStepProps {
  boardingPoints: EnrollmentBoardingPoint[];
  currency: Currency;
  unitPrice: number;
  depositPerPerson: number;
  submitError: string | null;
  isDisabled: boolean;
}

const pointLabel = (point: EnrollmentBoardingPoint): string =>
  `${point.location} · ${formatPickupTime(point.time)}`;

function BoardingSelect({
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
          {pointLabel(point)}
        </option>
      ))}
    </select>
  );
}

export function EnrollmentReviewStep({
  boardingPoints,
  currency,
  unitPrice,
  depositPerPerson,
  submitError,
  isDisabled,
}: EnrollmentReviewStepProps) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<DirectEnrollmentFormInput>();
  const titular = useWatch({ control, name: "titular" });
  const companions = useWatch({ control, name: "companions" }) ?? [];
  const hasBoardingPoints = boardingPoints.length > 0;
  const labelFor = (value: string): string => {
    const point = boardingPoints.find((item) => item.value === value);
    return point ? pointLabel(point) : "Sin punto de abordaje";
  };
  const seats = 1 + companions.length;
  const total = unitPrice * seats;
  const deposit = depositPerPerson * seats;

  return (
    <div className="space-y-5">
      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{submitError}</p>
        </div>
      )}

      {hasBoardingPoints && (
        <EnrollmentField
          id="de-titular-boarding"
          label="Punto de abordaje del titular *"
          error={errors.titular?.boardingPoint?.message}
        >
          <BoardingSelect
            id="de-titular-boarding"
            points={boardingPoints}
            disabled={isDisabled}
            invalid={Boolean(errors.titular?.boardingPoint)}
            {...register("titular.boardingPoint")}
          />
        </EnrollmentField>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Grupo ({seats})</h3>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          <li className="flex items-center justify-between gap-2 p-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-900">
                {titular.fullName}
              </span>
              {hasBoardingPoints && (
                <span className="block truncate text-xs text-slate-500">
                  {labelFor(titular.boardingPoint)}
                </span>
              )}
            </span>
            <span className="flex shrink-0 gap-1.5">
              <Badge variant="secondary">Titular</Badge>
              <Badge variant="outline">Adulto</Badge>
            </span>
          </li>
          {companions.map((companion, index) => (
            <li key={index} className="space-y-3 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {companion.fullName}
                  </span>
                  {hasBoardingPoints && (
                    <span className="block truncate text-xs text-slate-500">
                      {labelFor(
                        companion.inheritBoardingPoint
                          ? titular.boardingPoint
                          : companion.boardingPoint,
                      )}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 gap-1.5">
                  <Badge variant="secondary">Acompañante</Badge>
                  <Badge variant="outline">
                    {companion.passengerType === PASSENGER_TYPE.CHILD ? "Menor" : "Adulto"}
                  </Badge>
                </span>
              </div>
              {hasBoardingPoints && (
                <div className="space-y-2">
                  <div className="flex items-start gap-3">
                    <Controller
                      control={control}
                      name={`companions.${index}.inheritBoardingPoint`}
                      render={({ field }) => (
                        <Checkbox
                          id={`de-companion-${index}-inherit-boarding`}
                          checked={field.value}
                          onCheckedChange={(checked) => field.onChange(checked === true)}
                          onBlur={field.onBlur}
                          disabled={isDisabled}
                          className="mt-0.5"
                        />
                      )}
                    />
                    <Label
                      htmlFor={`de-companion-${index}-inherit-boarding`}
                      className="text-sm leading-snug font-medium text-slate-700"
                    >
                      Mismo punto de abordaje que el titular
                    </Label>
                  </div>
                  {!companion.inheritBoardingPoint && (
                    <EnrollmentField
                      id={`de-companion-${index}-boarding`}
                      label="Punto de abordaje"
                      error={errors.companions?.[index]?.boardingPoint?.message}
                    >
                      <BoardingSelect
                        id={`de-companion-${index}-boarding`}
                        points={boardingPoints}
                        disabled={isDisabled}
                        invalid={Boolean(errors.companions?.[index]?.boardingPoint)}
                        {...register(`companions.${index}.boardingPoint`)}
                      />
                    </EnrollmentField>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <dl className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm">
        <div className="flex justify-between gap-2 text-slate-600">
          <dt>
            {seats} {seats === 1 ? "lugar" : "lugares"} × {formatCurrency(unitPrice, { currency })}
          </dt>
          <dd>{formatCurrency(total, { currency })}</dd>
        </div>
        <div className="flex justify-between gap-2 font-bold text-slate-900">
          <dt>Total del viaje</dt>
          <dd>{formatCurrency(total, { currency })}</dd>
        </div>
        <div className="flex justify-between gap-2 font-semibold text-indigo-700">
          <dt>Anticipo requerido</dt>
          <dd>{formatCurrency(deposit, { currency })}</dd>
        </div>
        {deposit > 0 && (
          <p className="pt-1 text-xs text-slate-600">
            La reserva quedará en Pendiente de anticipo hasta registrar el abono en el Centro de
            Control.
          </p>
        )}
        {deposit === 0 && (
          <p className="pt-1 text-xs text-slate-600">
            Este tour no pide anticipo: la reserva quedará confirmada de inmediato.
          </p>
        )}
      </dl>

      <p className="text-xs leading-relaxed text-slate-500">
        Al confirmar, declaras contar con la autorización del titular para registrar sus datos
        personales y los de sus acompañantes conforme al{" "}
        <a
          href="/privacidad#viajeros"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-indigo-600 underline underline-offset-2"
        >
          Aviso de Privacidad
        </a>{" "}
        de la agencia.
      </p>
    </div>
  );
}
