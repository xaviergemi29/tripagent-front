import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface SimplifiedPrivacyNoticeProps {
  /** Responsable del tratamiento (la agencia en el Magic Link y el folleto; TripAgent en /registro). */
  responsibleName: string;
  /** Domicilio del responsable; sin él se omite la frase del domicilio. */
  responsibleAddress?: string | null;
  /** Datos que se recaban en ese formulario ("tu nombre y tu WhatsApp"). */
  dataCollected: string;
  /** Finalidad ("la gestión logística de este viaje"). */
  purpose: string;
  /** TripAgent como encargado tecnológico (formularios de una agencia). */
  viaTripAgent?: boolean;
  /** Cómo limitar el uso o ejercer derechos ARCO ("contactando a la agencia"). */
  rightsContact: string;
  /** Aviso de privacidad integral. */
  fullNoticeHref: string;
  /**
   * `plain` (por defecto): bloque discreto. `card`: tarjeta de confianza con escudo índigo y el
   * aviso integral en otra pestaña. `compact` (modal de pre-reserva en celular): tarjeta con un
   * resumen de una línea (responsable, finalidad y enlace al aviso integral) y el texto completo en
   * un desplegable. El texto legal es el mismo en las tres.
   */
  variant?: "plain" | "card" | "compact";
  className?: string;
}

/**
 * Aviso de privacidad simplificado (LFPDPPP 2025, arts. 15 fr. I–IV y 16 fr. II; 2026-11-22): se
 * muestra en cada formulario público que recaba datos. Dice quién es el responsable y su
 * domicilio, qué datos se piden, para qué, cómo limitar su uso y dónde leer el aviso integral.
 * Sin hooks: lo usan Server y Client Components.
 */
export function SimplifiedPrivacyNotice({
  responsibleName,
  responsibleAddress,
  dataCollected,
  purpose,
  viaTripAgent = false,
  rightsContact,
  fullNoticeHref,
  variant = "plain",
  className,
}: SimplifiedPrivacyNoticeProps) {
  const isCard = variant === "card" || variant === "compact";
  const opensNewTab = isCard || /^https?:\/\//.test(fullNoticeHref);
  const address = responsibleAddress?.trim();
  const viaPlatform = viaTripAgent ? ", utilizando la plataforma tecnológica TripAgent MX" : "";
  const fullNoticeLink = (
    <a
      href={fullNoticeHref}
      {...(opensNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "font-semibold text-indigo-600 underline hover:text-indigo-700",
        isCard && "underline-offset-2",
      )}
    >
      Aviso de Privacidad integral
    </a>
  );
  /** Texto legal (arts. 15 fr. I–IV y 16 fr. II), común a todas las variantes. */
  const legalText = (
    <>
      {responsibleName}
      {address ? `, con domicilio en ${address},` : ""} es responsable de {dataCollected} y los usa
      únicamente para {purpose}
      {viaPlatform}. No pedimos datos de salud. Para limitar su uso o ejercer tus derechos de
      acceso, rectificación, cancelación u oposición, {rightsContact}.
    </>
  );

  if (variant === "compact") {
    return (
      <aside
        aria-label="Aviso de privacidad simplificado"
        className={cn(
          "rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-[11px] leading-relaxed text-slate-600",
          className,
        )}
      >
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <span>
            <span className="font-semibold text-slate-800">{responsibleName}</span> es responsable
            de tus datos y los usa solo para {purpose}
            {viaTripAgent ? " vía TripAgent MX" : ""}. {fullNoticeLink}.
          </span>
        </p>
        <details className="group mt-1 pl-6">
          <summary className="cursor-pointer list-none font-semibold text-slate-700 underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Ver aviso de privacidad simplificado</span>
            <span className="hidden group-open:inline">Ocultar aviso</span>
          </summary>
          <p className="mt-1">
            <span className="mr-1 font-semibold text-slate-800">
              Aviso de privacidad simplificado.
            </span>
            {legalText}
          </p>
        </details>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Aviso de privacidad simplificado"
      className={cn(
        "flex items-start text-[11px] leading-relaxed",
        isCard
          ? "mt-4 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 text-slate-600"
          : "gap-2.5 rounded-xl border border-slate-200/80 bg-white/70 p-3 text-slate-500",
        className,
      )}
    >
      <ShieldCheck
        className={cn("mt-0.5 h-4 w-4 shrink-0", isCard ? "text-indigo-600" : "text-slate-400")}
        aria-hidden="true"
      />
      <p>
        <span className={cn("font-semibold", isCard ? "mr-1 text-slate-800" : "text-slate-600")}>
          Aviso de privacidad simplificado.{" "}
        </span>
        {legalText} Consulta el {fullNoticeLink}.
      </p>
    </aside>
  );
}
