"use client";

import { CircleHelp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TOUR_TARGET } from "../constants/guided-tours";

/** Botón «Ver guía»: repite la guía interactiva de la pantalla (también es su último paso). */
export function GuidedTourButton({
  onClick,
  className,
  variant = "default",
  label = "Ver guía",
}: {
  onClick: () => void;
  className?: string;
  /** `icon`: solo «?» (discreto, junto al título) con tooltip; área táctil de 44 px en celular. */
  variant?: "default" | "icon";
  /** Texto del tooltip y del `aria-label` en la variante `icon`. */
  label?: string;
}) {
  if (variant === "icon") {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onClick}
              data-tour={TOUR_TARGET.GUIDE_BUTTON}
              aria-label={label}
              className={cn(
                "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:outline-none md:h-9 md:w-9",
                className,
              )}
            >
              <CircleHelp className="h-5 w-5" aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      data-tour={TOUR_TARGET.GUIDE_BUTTON}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 shadow-xs transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700",
        className,
      )}
    >
      <CircleHelp className="h-4 w-4" aria-hidden />
      Ver guía
    </button>
  );
}
