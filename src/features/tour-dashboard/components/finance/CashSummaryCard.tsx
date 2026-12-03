import { ChevronDown, Landmark } from "lucide-react";
import type { CashSummaryOutput } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import { type Currency, CURRENCY } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import { cn } from "@/lib/utils";

interface CashSummaryCardProps {
  /** `metrics.cashSummary` del dashboard (lo calcula la API); sin él no se dibuja. */
  cashSummary?: CashSummaryOutput;
  currency: Currency;
  /** Abierto al montar (p. ej. en un tour cancelado, donde el corte de caja es lo central). */
  defaultOpen?: boolean;
}

/**
 * "Corte de caja" del tour: obligaciones (lugares vendidos y retenciones) separadas de la caja
 * (abonos, devoluciones y neto cobrado). En tours USD agrega la columna de pesos. Plegable para no
 * competir con la lista de pasajeros.
 */
export function CashSummaryCard({ cashSummary, currency, defaultOpen }: CashSummaryCardProps) {
  if (!cashSummary) return null;
  const money = (value: number) => formatCurrency(value, { currency });
  const mxn = currency === CURRENCY.USD ? cashSummary.mxn : null;
  const pesos = (value: number | undefined) =>
    value === undefined ? "—" : formatCurrency(value, { currency: CURRENCY.MXN });

  return (
    <details
      aria-label="Corte de caja"
      open={defaultOpen}
      className="group rounded-xl border border-slate-200 bg-white text-sm shadow-xs"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2 font-semibold text-slate-700">
          <Landmark className="h-4 w-4 text-slate-400" aria-hidden />
          Corte de caja
        </span>
        <span className="flex items-center gap-2 text-xs text-slate-500">
          Neto cobrado:
          <strong className="text-slate-900 tabular-nums">{money(cashSummary.netCollected)}</strong>
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="grid gap-3 border-t border-slate-100 px-4 py-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
          <SummaryTable
            title="Ventas y retenciones"
            subtitle="Lo que corresponde cobrar por lugares y penalizaciones"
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
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
          <SummaryTable
            title="Dinero en caja"
            subtitle="Entradas y salidas reales en tus cuentas"
            hasMxn={Boolean(mxn)}
            rows={[
              {
                label: "Abonos recibidos",
                value: `+${money(cashSummary.paymentsIn)}`,
                mxn: pesos(mxn?.paymentsIn),
                tone: "positive",
              },
              {
                label: "Devoluciones",
                value: `−${money(cashSummary.refundsOut)}`,
                mxn: pesos(mxn?.refundsOut),
                tone: cashSummary.refundsOut > 0 ? "negative" : "default",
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
      </div>
    </details>
  );
}

type SummaryRowTone = "default" | "positive" | "negative";

const ROW_TONE_CLASS: Record<SummaryRowTone, string> = {
  default: "text-slate-900",
  positive: "text-emerald-700",
  negative: "text-rose-600",
};

function SummaryTable({
  title,
  subtitle,
  hasMxn,
  rows,
}: {
  title: string;
  subtitle?: string;
  hasMxn: boolean;
  rows: Array<{
    label: string;
    value: string;
    mxn: string;
    tone?: SummaryRowTone;
    isTotal?: boolean;
  }>;
}) {
  return (
    <table className="w-full text-xs">
      <caption className="mb-1 text-left text-[11px] font-bold tracking-wider text-slate-500 uppercase">
        {title}
        {subtitle && (
          <span className="mt-0.5 block text-[11px] font-normal tracking-normal text-slate-400 normal-case">
            {subtitle}
          </span>
        )}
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
          <tr
            key={row.label}
            className={cn(row.isTotal && "border-t border-slate-200/80 font-bold text-slate-900")}
          >
            <th
              scope="row"
              className={cn(
                "py-0.5 text-left",
                row.isTotal ? "pt-1.5 font-bold text-slate-900" : "font-normal text-slate-600",
              )}
            >
              {row.label}
            </th>
            <td
              className={cn(
                "py-0.5 text-right whitespace-nowrap tabular-nums",
                row.isTotal
                  ? "pt-1.5 font-bold text-slate-900"
                  : cn("font-semibold", ROW_TONE_CLASS[row.tone ?? "default"]),
              )}
            >
              {row.value}
            </td>
            {hasMxn && (
              <td
                className={cn(
                  "py-0.5 pl-2 text-right whitespace-nowrap text-slate-500 tabular-nums",
                  row.isTotal && "pt-1.5",
                )}
              >
                {row.mxn}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
