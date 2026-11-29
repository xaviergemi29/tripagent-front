import { Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Currency } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";

interface RetentionChargeBadgeProps {
  /** Cargos vigentes de la reserva (`ledger.chargesTotal` / `retainedPenaltyTotal`). */
  amount: number;
  tourCurrency?: Currency;
  className?: string;
}

/** Insignia compacta de la fila del titular: la reserva tiene retenciones por cancelación. */
export function RetentionChargeBadge({
  amount,
  tourCurrency,
  className,
}: RetentionChargeBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-amber-800",
        className,
      )}
    >
      <Receipt className="h-3 w-3 shrink-0 text-amber-600" aria-hidden />
      Retención {formatCurrency(amount, { currency: tourCurrency })}
    </span>
  );
}
