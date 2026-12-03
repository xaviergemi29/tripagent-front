import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCurrency } from "@/shared/utils/currency.util";
import type { Currency } from "@/shared/constants/domain.constants";
import type { FinanceKpis } from "../../utils/finance-kpis.util";

interface FinanceKpiLinesProps {
  finance: FinanceKpis;
  currency: Currency;
  /** Escritorio: explica cada renglón con un Tooltip. */
  showHelp?: boolean;
}

export const PENDING_BALANCE_HELP =
  "Saldo pendiente de liquidar de los viajeros que ya tienen lugar apartado en este tour.";
export const PROJECTED_TOTAL_HELP =
  "Total que juntarías si se venden todos los lugares disponibles del tour.";

function WithHelp({ help, children }: { help?: string; children: ReactNode }) {
  if (!help) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className="cursor-help underline decoration-slate-300 decoration-dotted underline-offset-4"
          >
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64 text-xs">{help}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * Los dos renglones del KPI de cobranza, iguales en escritorio y celular: lo que deben las
 * reservas actuales y la proyección al llenar el tour. Textos para operadores nuevos.
 */
export function FinanceKpiLines({ finance, currency, showHelp = false }: FinanceKpiLinesProps) {
  const { activePendingBalance, hasActiveBookings, projectedTotal } = finance;

  const pendingLine =
    activePendingBalance > 0 ? (
      <span className="font-semibold text-amber-700">
        Te deben por cobrar: {formatCurrency(activePendingBalance, { currency })}
      </span>
    ) : hasActiveBookings ? (
      <span className="font-semibold text-emerald-600">
        Reservas actuales liquidadas ($0 por cobrar)
      </span>
    ) : (
      <span className="font-medium text-slate-500">Aún sin reservas por cobrar</span>
    );

  return (
    <div className="flex flex-col gap-1 text-xs break-words">
      <p>
        <WithHelp help={showHelp ? PENDING_BALANCE_HELP : undefined}>{pendingLine}</WithHelp>
      </p>
      <p className="font-medium text-slate-500">
        <WithHelp help={showHelp ? PROJECTED_TOTAL_HELP : undefined}>
          Si llenas el tour (100%): {formatCurrency(projectedTotal, { currency })}
        </WithHelp>
      </p>
    </div>
  );
}
