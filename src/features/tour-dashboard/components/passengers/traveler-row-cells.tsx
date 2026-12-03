import type { ReactNode, MouseEvent } from "react";
import { ArrowLeftRight, Lock, MoreVertical, UserMinus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SeatWithoutDepositBadge } from "@/features/tour-dashboard/components/passengers/SeatWithoutDepositBadge";
import type { FormStatus } from "@/features/tour-dashboard/schemas/tour-dashboard.schema";
import type { BookingPaymentStatus } from "@/shared/constants/domain.constants";
import { copyToClipboard } from "@/shared/utils/clipboard";
import {
  FORM_STATUS_DICT,
  PAYMENT_STATUS_DICT,
} from "@/shared/utils/config/status-dictionaries.config";
import { buildMagicLinkUrl } from "@/shared/utils/share-links.util";
import { resolveGroupPaymentStatus } from "@/features/tour-dashboard/utils/dashboard-travelers.util";
import { FORM_STATUS } from "@/shared/constants/domain.constants";

/**
 * Piezas comunes de las filas de la tabla de pasajeros (`TravelerGroup`): la celda de asiento,
 * las insignias de estado, el botón con tooltip y "copiar Magic Link". Las usan la fila del
 * titular, la de cada acompañante y la de cada lugar pendiente.
 */

/** Estilo de los tooltips de las acciones de la fila (escritorio y celular). */
export const ROW_TOOLTIP_CLASS = "bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white";

/** Textos de las acciones del grupo: los mismos en la tabla y en la tarjeta del celular. */
export const ROW_ACTION_LABEL = {
  statement: "Descargar estado de cuenta (PDF)",
  magicLink: "Copiar Magic Link del viajero",
  registerPayment: "Registrar abono",
  payments: "Ver estado de cuenta",
  bookingMenu: "Más opciones de la reserva",
  companionMenu: "Más opciones del acompañante",
  removeCompanion: "Dar de baja pasajero",
  releaseSlot: "Liberar lugar apartado",
} as const;

/** Copia el Magic Link del grupo (registro y estado de cuenta) sin propagar el clic a la fila. */
export async function copyMagicLink(event: MouseEvent, token?: string | null): Promise<void> {
  event.stopPropagation();
  if (!token) return;
  const success = await copyToClipboard(buildMagicLinkUrl(token));
  if (success) toast.success("Enlace copiado");
  else toast.error("Error al copiar");
}

/** Estado financiero del grupo (los valores los calcula la API; aquí solo se elige la etiqueta). */
export function FinancialStatusBadge({
  status,
  paidAmount,
  balance,
}: {
  status: BookingPaymentStatus;
  paidAmount: number;
  balance: number;
}) {
  // Misma regla que el filtro de pagos del Centro de Control.
  const resolved = resolveGroupPaymentStatus({ paymentStatus: status, paidAmount, balance });
  const config = PAYMENT_STATUS_DICT[resolved === "UNPAID" ? "PENDING" : resolved];

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap uppercase ${config.style}`}
    >
      {config.label}
    </span>
  );
}

/**
 * Estado del formulario del Magic Link: punto verde "Completo" o punto ámbar fijo "Pendiente"
 * (mismo indicador en escritorio y celular). Con `withPrefix`: "Registro completo/pendiente"
 * (tarjeta del celular, donde no hay encabezado de columna).
 */
export function RegistrationStatusBadge({
  status,
  withPrefix = false,
  className,
}: {
  status: FormStatus | string;
  withPrefix?: boolean;
  className?: string;
}) {
  const safeStatus = (status as FormStatus) || FORM_STATUS.PENDING;
  const config = FORM_STATUS_DICT[safeStatus] || FORM_STATUS_DICT.PENDING;
  const isCompleted = safeStatus === FORM_STATUS.COMPLETED;
  const label = withPrefix ? `Registro ${config.label.toLowerCase()}` : config.label;

  return (
    <span className={cn("flex items-center gap-1.5 text-xs font-medium", config.style, className)}>
      <span
        aria-hidden="true"
        className={cn(
          "h-2 w-2 shrink-0 rounded-full",
          isCompleted ? "bg-emerald-500" : "bg-amber-500",
        )}
      />
      {label}
    </span>
  );
}

/**
 * "Requiere anticipo": estado informativo (el grupo aún no cubre el anticipo y no puede elegir
 * asiento). Neutro a propósito: la alerta ámbar se reserva para `SeatWithoutDepositBadge`.
 */
export function RequiresDepositBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600",
        className,
      )}
    >
      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      <span>Requiere anticipo</span>
    </span>
  );
}

interface SeatCellProps {
  /** Derecho a asiento del grupo (`titular.hasSeatRight`, regla 8; lo calcula la API). */
  hasSeatRight: boolean;
  seatLabel?: string | null;
  isAuditMode?: boolean;
  onAssign: () => void;
}

/**
 * Contenido de la celda de asiento, igual para titular, acompañantes y lugares pendientes:
 * - con derecho: el asiento, "Sin asiento" (Modo Auditoría) o "[ Asignar Asiento ]";
 * - sin derecho pero con asiento: se conserva y se señala (decisión del PM, regla 8);
 * - sin derecho ni asiento: "Requiere anticipo".
 */
export function SeatCell({ hasSeatRight, seatLabel, isAuditMode, onAssign }: SeatCellProps) {
  if (hasSeatRight) {
    if (seatLabel) {
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-xs font-bold text-indigo-700">
          {seatLabel}
        </span>
      );
    }
    if (isAuditMode) {
      return <span className="text-xs font-medium text-slate-400">Sin asiento</span>;
    }
    return (
      <Badge
        variant="outline"
        className="cursor-pointer border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50"
        onClick={(event) => {
          event.stopPropagation();
          onAssign();
        }}
      >
        [ Asignar Asiento ]
      </Badge>
    );
  }

  if (seatLabel) return <SeatWithoutDepositBadge seatLabel={seatLabel} />;

  return <RequiresDepositBadge />;
}

/**
 * Colores de los botones de acciones de la fila (escritorio y celular). Cada acción tiene su tono
 * en reposo (borde, fondo, ícono y sombra) y uno más intenso al pasar el cursor:
 * - receipt (Comprobante PDF): azul cielo, un documento.
 * - magicLink (Copiar Magic Link): índigo, el color de la marca para compartir.
 * - whatsapp (Enviar Magic Link y cobro por WhatsApp): verde WhatsApp.
 * - payments (Ver estado de cuenta): esmeralda suave, dinero.
 * - registerPayment (Registrar abono en 1 clic): esmeralda sólido, la acción principal de cobro.
 * - remove (Dar de baja): rojo suave; es destructiva, así que en reposo no compite con las demás.
 */
export const ROW_ACTION_TONE = {
  receipt:
    "border-sky-200 bg-sky-50/60 text-sky-700 shadow-xs shadow-sky-100 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-800",
  magicLink:
    "border-indigo-200 bg-indigo-50/60 text-indigo-600 shadow-xs shadow-indigo-100 hover:border-indigo-300 hover:bg-indigo-100 hover:text-indigo-700",
  whatsapp:
    "border-green-200 bg-green-50/60 text-green-700 shadow-xs shadow-green-100 hover:border-green-300 hover:bg-green-100 hover:text-green-800",
  payments:
    "border-emerald-200 bg-emerald-50/60 text-emerald-700 shadow-xs shadow-emerald-100 hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-800",
  registerPayment:
    "border-emerald-600 bg-emerald-600 text-white shadow-xs shadow-emerald-200 hover:border-emerald-700 hover:bg-emerald-700 hover:text-white",
  remove:
    "border-red-100 bg-white text-red-400 shadow-xs shadow-red-50 hover:border-red-200 hover:bg-red-50 hover:text-red-600",
} as const;

/** Botón de icono con tooltip de las columnas de acciones (requiere un `TooltipProvider` arriba). */
export function RowActionButton({
  tooltip,
  ariaLabel,
  guideTarget,
  className,
  onClick,
  disabled,
  children,
}: {
  tooltip: string;
  /** Nombre accesible; por defecto, el texto del tooltip. */
  ariaLabel?: string;
  disabled?: boolean;
  /** Marca para la guía interactiva (`data-tour`, ver `features/onboarding`). */
  guideTarget?: string;
  className: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className}
          onClick={onClick}
          disabled={disabled}
          aria-label={ariaLabel ?? tooltip}
          data-tour={guideTarget}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" className={ROW_TOOLTIP_CLASS}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Menú ⋮ con "Transferir…" (titular o acompañante) y, si se pasa `onRemove`, "Dar de baja". El
 * disparador muestra `triggerAriaLabel` como tooltip y como nombre accesible.
 */
export function TransferMenu({
  label,
  triggerAriaLabel,
  triggerClassName,
  guideTarget,
  onSelect,
  onRemove,
}: {
  label: string;
  triggerAriaLabel: string;
  /** Tamaño del disparador (en celular, área táctil de 44 px). */
  triggerClassName?: string;
  /** Marca para la guía interactiva (`data-tour`, ver `features/onboarding`). */
  guideTarget?: string;
  onSelect: () => void;
  /** Baja del titular (elige nuevo titular o cancela la reserva completa). */
  onRemove?: () => void;
}) {
  return (
    <DropdownMenu>
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "h-9 w-9 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900",
                  triggerClassName,
                )}
                aria-label={triggerAriaLabel}
                data-tour={guideTarget}
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" className={ROW_TOOLTIP_CLASS}>
            {triggerAriaLabel}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DropdownMenuContent
        align="end"
        className="w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
      >
        <DropdownMenuItem
          className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-indigo-50/70 hover:text-indigo-600"
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
        >
          <ArrowLeftRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>{label}</span>
        </DropdownMenuItem>
        {onRemove && (
          <DropdownMenuItem
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
          >
            <UserMinus className="h-4 w-4" aria-hidden="true" />
            <span>Dar de baja</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
