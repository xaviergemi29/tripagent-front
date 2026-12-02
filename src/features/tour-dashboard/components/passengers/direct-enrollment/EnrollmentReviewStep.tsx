"use client";

import { useEffect, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { PASSENGER_TYPE, type Currency } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import type { DirectEnrollmentFormInput } from "../../../schemas/direct-enrollment.schema";
import {
  formatBoardingPointOption,
  type EnrollmentBoardingPoint,
} from "./EnrollmentBoardingSelect";

/** Aviso de error al confirmar: se enfoca y se lleva a la vista (en celular quedaría fuera de pantalla). */
function SubmitErrorAlert({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    ref.current?.focus();
  }, []);
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 outline-none"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}

interface EnrollmentReviewStepProps {
  /** Ids estables de los acompañantes (`useFieldArray`), para las llaves de la lista. */
  companionKeys: string[];
  boardingPoints: EnrollmentBoardingPoint[];
  currency: Currency;
  unitPrice: number;
  depositPerPerson: number;
  submitError: string | null;
}

export function EnrollmentReviewStep({
  companionKeys,
  boardingPoints,
  currency,
  unitPrice,
  depositPerPerson,
  submitError,
}: EnrollmentReviewStepProps) {
  const { control } = useFormContext<DirectEnrollmentFormInput>();
  const titular = useWatch({ control, name: "titular" });
  const companions = useWatch({ control, name: "companions" }) ?? [];
  const hasBoardingPoints = boardingPoints.length > 0;
  const pointNode = (value: string) => {
    const point = boardingPoints.find((item) => item.value === value);
    return point ? (
      <span className="block truncate text-xs text-slate-500">
        {formatBoardingPointOption(point)}
      </span>
    ) : (
      <span className="block truncate text-xs text-amber-700">
        Pendiente de elegir punto de abordaje
      </span>
    );
  };
  const seats = 1 + companions.length;
  const total = unitPrice * seats;
  const deposit = depositPerPerson * seats;

  return (
    <div className="space-y-5">
      {submitError && <SubmitErrorAlert key={submitError} message={submitError} />}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Grupo ({seats})</h3>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          <li className="flex items-center justify-between gap-2 p-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-900">
                {titular.fullName}
              </span>
              {hasBoardingPoints && pointNode(titular.boardingPoint)}
            </span>
            <span className="flex shrink-0 gap-1.5">
              <Badge variant="secondary">Titular</Badge>
              <Badge variant="outline">Adulto</Badge>
            </span>
          </li>
          {companions.map((companion, index) => (
            <li key={companionKeys[index] ?? index} className="p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {companion.fullName}
                  </span>
                  {hasBoardingPoints &&
                    pointNode(
                      companion.inheritBoardingPoint
                        ? titular.boardingPoint
                        : companion.boardingPoint,
                    )}
                </span>
                <span className="flex shrink-0 gap-1.5">
                  <Badge variant="secondary">Acompañante</Badge>
                  <Badge variant="outline">
                    {companion.passengerType === PASSENGER_TYPE.CHILD ? "Menor" : "Adulto"}
                  </Badge>
                </span>
              </div>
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
