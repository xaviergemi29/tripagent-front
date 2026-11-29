import type { Currency } from "@/shared/constants/domain.constants";
import type { BookingStatementOutput } from "@/shared/schemas/booking-statement.schema";
import { getBookingChargeText } from "@/shared/utils/config/status-dictionaries.config";
import { formatCurrency } from "@/shared/utils/currency.util";
import { buildPendingAccountSummary } from "../../utils/pending-account-summary.util";

interface PendingAccountSummaryCardProps {
  totalAmount: number;
  depositAmount: number | null;
  statement?: BookingStatementOutput | null;
  currency: Currency;
}

/**
 * "Resumen de tu cuenta" de PENDING_PAYMENT, en lenguaje llano: lugares × precio = total y dos
 * bloques ("1. Anticipo para confirmar hoy" y "2. Restante antes o el día del viaje"). Variante solo
 * de esta vista; el estado de cuenta contable (`BookingStatementBreakdown`) sigue en las demás.
 */
export function PendingAccountSummaryCard({
  totalAmount,
  depositAmount,
  statement,
  currency,
}: PendingAccountSummaryCardProps) {
  const summary = buildPendingAccountSummary({ totalAmount, depositAmount, statement });
  const money = (value: number) => formatCurrency(value, { currency });
  const seatsLabel =
    summary.seats !== null && summary.unitPrice !== null
      ? `${summary.seats} ${summary.seats === 1 ? "lugar" : "lugares"} × ${money(summary.unitPrice)}`
      : null;

  return (
    <section
      aria-label="Resumen de tu cuenta"
      className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 tabular-nums shadow-sm"
    >
      <h2 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">
        Resumen de tu cuenta
      </h2>

      <dl className="space-y-1.5 text-sm">
        {seatsLabel && statement && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-600">{seatsLabel}</dt>
            <dd className="font-semibold whitespace-nowrap text-slate-800">
              {money(statement.concepts.baseActive)}
            </dd>
          </div>
        )}
        {statement?.concepts.charges.map((charge, index) => (
          <div
            key={`${charge.createdAt}-${index}`}
            className="flex items-baseline justify-between gap-3"
          >
            <dt className="text-amber-800">+ {getBookingChargeText(charge.type)}</dt>
            <dd className="font-semibold whitespace-nowrap text-amber-800">
              {money(charge.amount)}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 pt-1.5">
          <dt className="font-bold text-slate-800">Total del viaje</dt>
          <dd className="font-bold whitespace-nowrap text-slate-900">{money(summary.total)}</dd>
        </div>
        {summary.paid > 0 && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-600">Ya pagaste</dt>
            <dd className="font-semibold whitespace-nowrap text-emerald-700">
              {money(summary.paid)}
            </dd>
          </div>
        )}
      </dl>

      {summary.hasDepositBlock ? (
        <>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
            <p className="text-sm font-bold text-indigo-900">1. Anticipo para confirmar hoy</p>
            <p className="mt-1 text-2xl font-black text-indigo-700">{money(summary.depositDue)}</p>
            {summary.depositPerPerson !== null && (
              <p className="mt-0.5 text-xs font-medium text-indigo-700/80">
                ({money(summary.depositPerPerson)} por persona)
              </p>
            )}
          </div>
          {summary.remaining > 0 ? (
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-700">
                2. Restante antes o el día del viaje
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900">{money(summary.remaining)}</p>
            </div>
          ) : (
            // El anticipo cubre el 100 %: se dice explícitamente para que no busquen otro pago.
            <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
              Sin saldo restante: con el anticipo tu viaje queda pagado.
            </p>
          )}
        </>
      ) : (
        summary.remaining > 0 && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
            <p className="text-sm font-bold text-indigo-900">
              {summary.paid > 0 ? "Restante antes o el día del viaje" : "Total a pagar"}
            </p>
            <p className="mt-1 text-2xl font-black text-indigo-700">{money(summary.remaining)}</p>
          </div>
        )
      )}
    </section>
  );
}
