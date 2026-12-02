"use client";

import { CalendarX2, EllipsisVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TourActionsMenuProps {
  /** Sin acción (tour finalizado o cancelado) no se ofrece cancelar el tour. */
  onCancelTour?: () => void;
  className?: string;
}

/** Menú ⋮ de «Más opciones del tour»: hoy solo lo destructivo (Cancelar tour). */
export function TourActionsMenu({ onCancelTour, className }: TourActionsMenuProps) {
  if (!onCancelTour) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label="Más opciones del tour"
          className={className}
        >
          <EllipsisVertical className="h-5 w-5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {onCancelTour && (
          <DropdownMenuItem variant="destructive" onSelect={onCancelTour} className="py-2.5">
            <CalendarX2 aria-hidden="true" /> Cancelar tour
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
