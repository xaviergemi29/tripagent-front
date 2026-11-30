"use client";

import * as React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConfirmDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  onConfirm: () => void;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  /**
   * `false`: el diálogo no se cierra al confirmar; lo cierra quien lo usa (p. ej. al terminar de
   * guardar, para mostrar `isLoading`). Por defecto se cierra, como siempre.
   */
  closeOnConfirm?: boolean;
  /** Deshabilita ambos botones y muestra "Guardando…" en el de confirmar. */
  isLoading?: boolean;
  /** Ícono opcional junto al título (se dibuja en un círculo ámbar). */
  icon?: React.ReactNode;
  /** Estilo del botón de confirmar. `isDestructive` equivale a "destructive". */
  confirmVariant?: "default" | "indigo" | "destructive";
}

const BUTTON_SIZE = "h-11 w-full sm:h-10 sm:w-auto";

const CONFIRM_VARIANT_CLASSES = {
  default: "",
  indigo: "bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-600",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
} as const;

export function ConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  onConfirm,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  isDestructive = false,
  closeOnConfirm = true,
  isLoading = false,
  icon,
  confirmVariant = "default",
}: ConfirmDialogProps) {
  const handleConfirm = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (isLoading) return;
    onConfirm();
    if (closeOnConfirm) onOpenChange(false);
  };

  const variant = isDestructive ? "destructive" : confirmVariant;

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader className="place-items-start text-left">
          {icon ? (
            <div className="flex items-center gap-3 text-left">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-200/70 bg-amber-50 text-amber-600"
              >
                {icon}
              </div>
              <AlertDialogTitle>{title}</AlertDialogTitle>
            </div>
          ) : (
            <AlertDialogTitle>{title}</AlertDialogTitle>
          )}
          <AlertDialogDescription asChild>
            <div className="text-left">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={isLoading} className={BUTTON_SIZE}>
            {cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={isLoading}
            className={`${BUTTON_SIZE} ${CONFIRM_VARIANT_CLASSES[variant]}`.trim()}
          >
            {isLoading ? "Guardando…" : confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
