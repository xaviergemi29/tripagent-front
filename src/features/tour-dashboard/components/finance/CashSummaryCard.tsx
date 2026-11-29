import { ChevronDown, Landmark } from "lucide-react";
import type { CashSummaryOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { type Currency, CURRENCY } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";

interface CashSummaryCardProps {
  /** `metrics.cashSummary` del dashboard (lo calcula la API); sin él no se dibuja. */
  cashSummary?: CashSummaryOutput;
  currency: Currency;
}

/**
 * "Corte de caja" del tour: obligaciones (lugares vendidos y retenciones) separadas de la caja
 * (abonos, devoluciones y neto cobrado). En tours USD agrega la columna de pesos. Plegable para no
 * competir con la lista de pasajeros.
 */
export function CashSummaryCard({ cashSummary, currency }: CashSummaryCardProps) {
  if (!cashSummary) return null;
  const money = (value: number) => formatCurrency(value, { currency });
  const mxn = currency === CURRENCY.USD ? cashSummary.mxn : null;
  const pesos = (value: number | undefined) =>
    value === undefined ? "—" : formatCurrency(value, { currency: CURRENCY.MXN });

  return (
    <details
      aria-label="Corte de caja"
      className="group rounded-xl border border-slate-200 bg-white text-sm shadow-xs"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2 font-semibold text-slate-700">
          <Landmark className="h-4 w-4 text-slate-400" aria-hidden />
          Corte de caja
        </span>
        <span className="flex items-center gap-2 text-xs text-slate-500">
          Neto cobrado:
          <strong className="text-slate-900">{money(cashSummary.netCollected)}</strong>
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="grid gap-4 border-t border-slate-100 px-4 py-3 sm:grid-cols-2">
        <SummaryTable
          title="Obligaciones"
          hasMxn={Boolean(mxn)}
          rows={[
            {
              label: "Lugares vendidos",
              value: money(cashSummary.seatObligations),
              mxn: "—",
            },
            {
              label: "Retenciones",
              value: money(cashSummary.retentionCharges),
              mxn: pesos(mxn?.retentionCharges),
            },
          ]}
        />
        <SummaryTable
          title="Caja"
          hasMxn={Boolean(mxn)}
          rows={[
            {
              label: "Abonos recibidos",
              value: `+${money(cashSummary.paymentsIn)}`,
              mxn: pesos(mxn?.paymentsIn),
            },
            {
              label: "Devoluciones",
              value: `−${money(cashSummary.refundsOut)}`,
              mxn: pesos(mxn?.refundsOut),
            },
            {
              label: "Neto cobrado",
              value: money(cashSummary.netCollected),
              mxn: pesos(mxn?.netCollected),
              isTotal: true,
            },
          ]}
        />
      </div>
    </details>
  );
}

function SummaryTable({
  title,
  hasMxn,
  rows,
}: {
  title: string;
  hasMxn: boolean;
  rows: Array<{ label: string; value: string; mxn: string; isTotal?: boolean }>;
}) {
  return (
    <table className="w-full text-xs">
      <caption className="mb-1 text-left text-[11px] font-bold tracking-wider text-slate-500 uppercase">
        {title}
      </caption>
      {hasMxn && (
        <thead>
          <tr className="text-[10px] text-slate-400">
            <th scope="col" className="text-left font-medium">
              <span className="sr-only">Concepto</span>
            </th>
            <th scope="col" className="text-right font-medium">
              USD
            </th>
            <th scope="col" className="text-right font-medium">
              MXN
            </th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={row.isTotal ? "border-t border-slate-100 font-bold" : ""}>
            <th scope="row" className="py-0.5 text-left font-normal text-slate-600">
              {row.label}
            </th>
            <td className="py-0.5 text-right font-semibold whitespace-nowrap text-slate-900">
              {row.value}
            </td>
            {hasMxn && (
              <td className="py-0.5 pl-2 text-right whitespace-nowrap text-slate-500">{row.mxn}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
