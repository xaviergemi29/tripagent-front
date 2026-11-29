import type { Currency } from "@/shared/constants/domain.constants";
import type { BookingStatementOutput } from "@/shared/schemas/booking-statement.schema";
import { getBookingChargeText } from "@/shared/utils/config/status-dictionaries.config";
import { formatCurrency } from "@/shared/utils/currency.util";

interface BookingStatementBreakdownProps {
  /** `statement` del Magic Link; sin él (API anterior) no se dibuja nada. */
  statement?: BookingStatementOutput | null;
  currency?: Currency;
  className?: string;
}

/**
 * Estado de cuenta del cliente en dos bloques: Conceptos (lugares × precio + cargos = total) y
 * Movimientos de caja (abonos − devoluciones = pagado neto), más el saldo. Los montos los calcula la
 * API; aquí solo se presentan. Los cargos van sin nombre del pasajero. Server-safe.
 */
export function BookingStatementBreakdown({
  statement,
  currency,
  className = "",
}: BookingStatementBreakdownProps) {
  if (!statement) return null;
  const { concepts, cash, balance } = statement;
  const money = (value: number) => formatCurrency(value, { currency });
  const seatsLabel = `${concepts.seats} ${concepts.seats === 1 ? "lugar" : "lugares"} × ${money(concepts.unitPrice)}`;

  return (
    <section
      aria-label="Desglose del estado de cuenta"
      className={`space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs ${className}`}
    >
      <div>
        <p className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          Conceptos
        </p>
        <dl className="space-y-1">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-600">{seatsLabel}</dt>
            <dd className="font-semibold whitespace-nowrap text-slate-800">
              {money(concepts.baseActive)}
            </dd>
          </div>
          {concepts.charges.map((charge, index) => (
            <div key={`${charge.createdAt}-${index}`} className="flex justify-between gap-3">
              <dt className="text-amber-800">+ {getBookingChargeText(charge.type)}</dt>
              <dd className="font-semibold whitespace-nowrap text-amber-800">
                {money(charge.amount)}
              </dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-1">
            <dt className="font-bold text-slate-800">Total de la reserva</dt>
            <dd className="font-bold whitespace-nowrap text-slate-900">
              {money(concepts.totalObligation)}
            </dd>
          </div>
        </dl>
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          Movimientos de caja
        </p>
        <dl className="space-y-1">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-600">Abonos recibidos</dt>
            <dd className="font-semibold whitespace-nowrap text-emerald-700">
              +{money(cash.paymentsTotal)}
            </dd>
          </div>
          {cash.refundsTotal > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-600">Devoluciones</dt>
              <dd className="font-semibold whitespace-nowrap text-sky-700">
                −{money(cash.refundsTotal)}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-1">
            <dt className="font-bold text-slate-800">Pagado neto</dt>
            <dd className="font-bold whitespace-nowrap text-slate-900">{money(cash.netPaid)}</dd>
          </div>
        </dl>
      </div>

      <div className="flex justify-between gap-3 rounded-lg bg-slate-50 px-2.5 py-2">
        <span className="font-bold text-slate-800">
          {balance > 0 ? "Saldo por pagar" : balance < 0 ? "Saldo a favor" : "Saldo"}
        </span>
        <span
          className={`font-extrabold whitespace-nowrap ${
            balance > 0 ? "text-indigo-900" : balance < 0 ? "text-sky-700" : "text-emerald-700"
          }`}
        >
          {money(Math.abs(balance))}
        </span>
      </div>
    </section>
  );
}
