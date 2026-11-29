"use client";

import { CalendarX2, EllipsisVertical, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TourActionsMenuProps {
  /** Con acción, el menú incluye "Compartir con staff" (en celular; en escritorio es un botón aparte). */
  onShareWithStaff?: () => void;
  /** Sin acción (tour finalizado o cancelado) no se ofrece cancelar el tour. */
  onCancelTour?: () => void;
  className?: string;
}

/** Menú ⋮ de «Más opciones del tour»: agrupa lo secundario y lo destructivo (Cancelar tour). */
export function TourActionsMenu({
  onShareWithStaff,
  onCancelTour,
  className,
}: TourActionsMenuProps) {
  if (!onShareWithStaff && !onCancelTour) return null;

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
        {onShareWithStaff && (
          <DropdownMenuItem onSelect={onShareWithStaff} className="py-2.5">
            <Share2 aria-hidden="true" /> Compartir con staff
          </DropdownMenuItem>
        )}
        {onShareWithStaff && onCancelTour && <DropdownMenuSeparator />}
        {onCancelTour && (
          <DropdownMenuItem variant="destructive" onSelect={onCancelTour} className="py-2.5">
            <CalendarX2 aria-hidden="true" /> Cancelar tour
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
