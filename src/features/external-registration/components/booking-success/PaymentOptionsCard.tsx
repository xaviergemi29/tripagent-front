"use client";

import { AlertCircle, Banknote, Building2, CreditCard, MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import type { BookingSuccessViewProps } from "./types";
import { BankTransferDetails } from "../BankTransferDetails";

interface PaymentOptionsCardProps {
  booking: BookingSuccessViewProps["booking"];
  /** WhatsApp de la agencia: pedir los datos de transferencia si aún no tiene cuentas. */
  agencyPhone: string;
  tourTitle: string;
}

/**
 * "Métodos y opciones de pago" (transferencia con CLABE y tarjeta, link de pago y
 * efectivo, según lo que acepte el tour). Sin ningún método, invita a contactar a la agencia.
 */
export function PaymentOptionsCard({ booking, agencyPhone, tourTitle }: PaymentOptionsCardProps) {
  const bankAccounts = (booking.bankAccounts ?? []).filter((account) => account.clabeNumber.trim());
  const showBankTransfer = booking.acceptsBankTransfer && bankAccounts.length > 0;
  // El tour acepta transferencia, pero la agencia no tiene cuentas (regla 22): en lugar de un bloque
  // en blanco, el cliente pide los datos por WhatsApp.
  const needsTransferData = booking.acceptsBankTransfer && bankAccounts.length === 0;

  // Solo se muestra la tarjeta de pagos si el tour acepta al menos un método con sus datos.
  const hasAnyPaymentMethod =
    showBankTransfer ||
    needsTransferData ||
    booking.acceptsCreditCard ||
    (booking.acceptsCash && booking.cashInstructions);

  return hasAnyPaymentMethod ? (
    <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
      {/* Encabezado Principal */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-1.5 rounded-full bg-indigo-600"></div>
          <h2 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">
            Métodos y opciones de pago
          </h2>
        </div>
      </div>

      {/* Contenedores Modulares de Pagos */}
      <div className="space-y-3">
        {/* OPCIÓN 1: TRANSFERENCIA BANCARIA */}
        {showBankTransfer && <BankTransferDetails accounts={bankAccounts} />}

        {needsTransferData && (
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50 p-4 transition-all">
            <div className="mb-1.5 flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-indigo-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                Transferencia bancaria
              </h3>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-500">
              La agencia te compartirá sus datos de transferencia por WhatsApp.
            </p>
            <a
              href={buildWhatsAppUrl(agencyPhone, {
                message: `Hola, quiero pagar por transferencia mi reservación para "${tourTitle}". ¿Me compartes los datos bancarios?`,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Contactar a la agencia por WhatsApp para pedir datos de transferencia</span>
            </a>
          </div>
        )}

        {/* OPCIÓN 2: PAGO CON TARJETA. Sin enlace de pago desde el 2026-11-22: el cliente le pide a la
            agencia por WhatsApp cómo pagar (mismo patrón que la transferencia sin CLABE). */}
        {booking.acceptsCreditCard && (
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50 p-4 transition-all">
            <div className="mb-1.5 flex items-center gap-2">
              <CreditCard className="h-4 w-4 shrink-0 text-indigo-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                Pago con tarjeta
              </h3>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-500">
              Para pagar con tarjeta de crédito o débito, escríbele a la agencia por WhatsApp y te
              indicará cómo hacerlo.
            </p>
            <a
              href={buildWhatsAppUrl(agencyPhone, {
                message: `Hola, quiero pagar con tarjeta mi reservación para "${tourTitle}". ¿Cómo puedo hacerlo?`,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Contactar a la agencia por WhatsApp para pagar con tarjeta</span>
            </a>
          </div>
        )}

        {/* OPCIÓN 3: PAGO EN EFECTIVO */}
        {booking.acceptsCash && booking.cashInstructions?.trim() && (
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50 p-4 transition-all">
            <div className="mb-1.5 flex items-center gap-2">
              <Banknote className="h-4 w-4 shrink-0 text-emerald-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                Pago en Efectivo
              </h3>
            </div>

            <p className="rounded-xl border border-slate-100 bg-white/70 p-3 text-xs leading-relaxed font-medium whitespace-pre-line text-slate-600">
              {booking.cashInstructions}
            </p>
          </div>
        )}
      </div>
    </section>
  ) : (
    /* FALLBACK: Sin métodos de pago configurados */
    <div className="flex flex-col items-center gap-2 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800 shadow-sm">
      <AlertCircle className="h-6 w-6 text-amber-600" />
      <p>Contacta a tu agencia por WhatsApp para recibir las instrucciones y opciones de pago.</p>
    </div>
  );
}
