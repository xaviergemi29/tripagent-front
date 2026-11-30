import type { ComponentType } from "react";
import { CalendarClock, Check, CheckCircle2, CirclePause } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_STATUS } from "@/shared/constants/domain.constants";
import type { SubscriptionOutput } from "../../schemas/subscription.schema";
import { getAvailablePaymentChannels } from "../../utils/subscription.util";

/** Lo que sigue disponible en modo consulta (resumen del "candado suave"). */
const KEPT = [
  "Manifiestos y estados de cuenta en PDF",
  "Historial de tours, croquis y abonos",
  "Tu base de viajeros completa",
  "Enlaces de viajeros ya entregados",
] as const;

/** Lo que se detiene en modo consulta. */
const PAUSED = [
  "Crear y editar tours",
  "Reservas rápidas y ventas desde folletos",
  "Asignar y reubicar asientos",
  "Registrar abonos nuevos",
  "Cambios en agencia y viajeros",
] as const;

interface ContinuityPoint {
  icon: ComponentType<{ className?: string }>;
  iconClassName: string;
  title: string;
  description: string;
}

type ContinuityContent =
  | { kind: "lists"; heading: string; lead: string }
  | {
      kind: "points";
      heading: string;
      points: [ContinuityPoint, ContinuityPoint];
      footnote: string;
    };

const POINT_ICON = "size-4 shrink-0 mt-0.5";

/** Medio de pago de TripAgent con el que se redacta el copy, según lo que la API tiene configurado. */
const describePayChannel = (subscription: SubscriptionOutput): string => {
  const { hasCard, hasSpei } = getAvailablePaymentChannels(subscription);
  if (hasCard && hasSpei) return " por transferencia SPEI o con tarjeta";
  if (hasSpei) return " por transferencia SPEI";
  return hasCard ? " con tarjeta" : "";
};

/**
 * Copy de continuidad por estado (lo calcula la API, sin recalcular): prueba vigente y modo consulta
 * muestran qué se conserva y qué se pausa; el plan activo (y la baja que aún opera) muestra sus
 * detalles y un recordatorio breve de qué pasa si no renueva.
 */
const getContinuityContent = (subscription: SubscriptionOutput): ContinuityContent => {
  if (subscription.isReadOnly) {
    return {
      kind: "lists",
      heading: "Tu cuenta está en modo consulta",
      lead: `Activa el Plan Agencia PRO${describePayChannel(subscription)} para retomar tu operación al instante, sin perder ningún dato.`,
    };
  }

  if (subscription.status === SUBSCRIPTION_STATUS.TRIALING) {
    return {
      kind: "lists",
      heading: "¿Qué pasa al terminar tu prueba?",
      lead: "Nunca secuestramos tu información ni afectamos a tus viajeros confirmados.",
    };
  }

  const footnote =
    "Si no renuevas a tiempo, la cuenta pasa a modo consulta: conservas tus datos y PDFs, pero se pausan las altas y los cambios.";
  const operationPoint: ContinuityPoint = {
    icon: CheckCircle2,
    iconClassName: cn(POINT_ICON, "text-emerald-600"),
    title: "Operación completa habilitada",
    description:
      "Tienes acceso ilimitado a tours, enlaces de viajeros, croquis del autobús, rooming list y estados de cuenta PDF.",
  };

  if (subscription.status === SUBSCRIPTION_STATUS.CANCEL_SCHEDULED) {
    return {
      kind: "points",
      heading: "Detalles de tu suscripción",
      points: [
        operationPoint,
        {
          icon: CalendarClock,
          iconClassName: cn(POINT_ICON, "text-indigo-600"),
          title: "Operas hasta tu fecha de corte",
          description:
            "Después de esa fecha tu cuenta pasa a modo consulta, sin perder información. Puedes reactivar tu suscripción antes del corte.",
        },
      ],
      footnote: "",
    };
  }

  return {
    kind: "points",
    heading: "Detalles de tu suscripción",
    points: [
      operationPoint,
      {
        icon: CalendarClock,
        iconClassName: cn(POINT_ICON, "text-indigo-600"),
        title: "Renovación manual sin cargos automáticos",
        description: `Tú decides cuándo renovar tu siguiente mensualidad${describePayChannel(subscription)} antes de tu fecha de corte.`,
      },
    ],
    footnote,
  };
};

function BulletColumn({
  title,
  items,
  variant,
}: {
  title: string;
  items: readonly string[];
  variant: "kept" | "paused";
}) {
  const Icon = variant === "kept" ? Check : CirclePause;
  return (
    <div>
      <p
        className={cn(
          "mb-2 flex items-center gap-1.5 text-xs font-bold",
          variant === "kept" ? "text-emerald-700" : "text-slate-700",
        )}
      >
        <Icon
          className={cn("size-3.5 shrink-0", variant === "paused" && "text-slate-400")}
          strokeWidth={variant === "kept" ? 3 : 2}
          aria-hidden
        />
        {title}
      </p>
      <ul className="space-y-1.5 text-xs leading-snug text-slate-600">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <span
              className={cn(
                "mt-1.5 size-1.5 shrink-0 rounded-full",
                variant === "kept" ? "bg-emerald-500" : "bg-slate-400",
              )}
              aria-hidden
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Bloque informativo de la tarjeta "Estatus Actual": qué pasa con la operación de la agencia según
 * su estado (prueba, modo consulta o plan activo). Sustituye a la tarjeta independiente "¿Qué pasa
 * si vence mi periodo de prueba?".
 */
export function SubscriptionContinuityInfo({ subscription }: { subscription: SubscriptionOutput }) {
  const content = getContinuityContent(subscription);

  return (
    <div className="mt-6">
      <span className="mb-3 block text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
        {content.heading}
      </span>
      <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
        {content.kind === "lists" ? (
          <>
            <p className="text-xs leading-relaxed text-slate-600">{content.lead}</p>
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 border-t border-slate-200/80 pt-2.5 sm:grid-cols-2">
              <BulletColumn title="Lo que conservas" items={KEPT} variant="kept" />
              <BulletColumn title="Lo que se pausa" items={PAUSED} variant="paused" />
            </div>
          </>
        ) : (
          <>
            <ul className="space-y-3">
              {content.points.map(({ icon: Icon, iconClassName, title, description }) => (
                <li key={title} className="flex items-start gap-2.5">
                  <Icon className={iconClassName} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{title}</p>
                    <p className="text-xs leading-relaxed text-slate-600">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
            {content.footnote && (
              <p className="border-t border-slate-200/80 pt-3 text-[11px] leading-relaxed text-slate-500">
                {content.footnote}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
