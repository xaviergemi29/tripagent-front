"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Desde este largo la descripción se recorta con "Leer más" para no alejar el CTA "Iniciar Reserva". */
export const BROCHURE_DESCRIPTION_COLLAPSE_AT = 280;

interface BrochureDescriptionProps {
  /** `tours.description` (itinerario e inclusiones). Vacío o `null`: no se dibuja nada. */
  description?: string | null;
}

/** Tarjeta "Acerca de este viaje" del folleto público (`/p/[id]`, OBS-016). */
export function BrochureDescription({ description }: BrochureDescriptionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const text = description?.trim();
  if (!text) return null;

  const isLong = text.length > BROCHURE_DESCRIPTION_COLLAPSE_AT;
  const isCollapsed = isLong && !isExpanded;

  return (
    <section
      aria-labelledby="brochure-about-title"
      className="space-y-3 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Info className="h-4 w-4" aria-hidden="true" />
        </div>
        <h3 id="brochure-about-title" className="text-base leading-tight font-bold text-slate-900">
          Acerca de este viaje
        </h3>
      </div>
      <p
        id="brochure-about-text"
        className={`text-sm leading-relaxed whitespace-pre-line text-slate-600 ${
          isCollapsed ? "line-clamp-5" : ""
        }`}
      >
        {text}
      </p>
      {isLong && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={isExpanded}
          aria-controls="brochure-about-text"
          onClick={() => setIsExpanded((value) => !value)}
          className="h-10 px-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          {isExpanded ? "Ver menos" : "Leer más"}
        </Button>
      )}
    </section>
  );
}
