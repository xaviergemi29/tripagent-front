import { CalendarOff } from "lucide-react";

/**
 * Folleto público que ya no existe (`/p/[id]` con 404): tour cancelado, borrado o enlace inválido.
 * La API responde lo mismo en todos los casos, así que el texto no adivina el motivo y remite al
 * enlace personal de la reserva o a la agencia. Server-safe.
 */
export function BrochureUnavailable() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
          <CalendarOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Este viaje ya no está disponible</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Es posible que la salida haya sido cancelada, haya finalizado o el enlace ya no esté
          activo. Si ya apartaste tu lugar, consulta el estatus de tu reserva en el enlace personal
          que recibiste por WhatsApp o contacta directamente a tu agencia.
        </p>
      </div>
    </main>
  );
}
