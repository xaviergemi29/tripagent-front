"use client";

import { useState } from "react";
import { Building2, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard } from "@/shared/utils/clipboard";
import type { PublicBankAccountOutput } from "@/shared/schemas/bank-account.schema";
import {
  formatAccountHolderForDisplay,
  formatBankNameForDisplay,
  formatCardNumberForDisplay,
  formatClabeForDisplay,
} from "@/shared/utils/bank-account.util";

type CopiedField = "CLABE" | "CARD";

/** Textos de cada dato copiable (botón, toast y error). */
const COPY_TEXT: Record<
  CopiedField,
  { button: string; done: string; toast: string; error: string }
> = {
  CLABE: {
    button: "Copiar CLABE",
    done: "¡Copiada!",
    toast: "CLABE copiada al portapapeles",
    error: "Por favor, copia la CLABE manualmente.",
  },
  CARD: {
    button: "Copiar tarjeta",
    done: "¡Copiada!",
    toast: "Número de tarjeta copiado al portapapeles",
    error: "Por favor, copia el número de tarjeta manualmente.",
  },
};

function BankAccountRow({
  label,
  copyLabel,
  value,
  field,
  isCopied,
  onCopy,
}: {
  label: string;
  /** Texto del `aria-label` del botón ("Copiar CLABE Interbancaria de la cuenta 2"). */
  copyLabel: string;
  value: string;
  field: CopiedField;
  isCopied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-2 border-t border-slate-100 pt-2.5">
      <div>
        <span className="mb-0.5 block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
          {label}
        </span>
        {/* 13 px y sin tracking extra: la CLABE (18) y la tarjeta (16) caben en una línea a 375 px. */}
        <span className="block font-mono text-[13px] font-bold tracking-tight whitespace-nowrap text-slate-900 min-[390px]:text-sm sm:text-base">
          {value}
        </span>
      </div>

      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copiar ${copyLabel}`}
        // CLABE: acción principal (índigo); tarjeta: secundaria de alto contraste.
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold shadow-xs transition active:scale-95 ${
          field === "CLABE"
            ? "bg-indigo-600 text-white hover:bg-indigo-700"
            : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
        }`}
      >
        {isCopied ? (
          <>
            <Check className="h-4 w-4" />
            <span>{COPY_TEXT[field].done}</span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            <span>{COPY_TEXT[field].button}</span>
          </>
        )}
      </button>
    </div>
  );
}

interface BankTransferDetailsProps {
  /**
   * Cuentas de la agencia en el orden de la API, con la tarjeta si la agencia la capturó (OBS-030
   * reabierto el 2026-11-29: se muestra en pantalla; el estado de cuenta PDF nunca la imprime).
   */
  accounts: readonly PublicBankAccountOutput[];
}

/**
 * Bloque "Transferencia Bancaria" del Magic Link: un bloque por cuenta (banco, beneficiario, CLABE y,
 * si existe, número de tarjeta, cada uno con su botón de copiar) y la nota del concepto de pago. Mismo
 * formato en "Métodos y opciones de pago" (`PaymentOptionsCard`) y en "Dónde hacer tus próximos
 * pagos" (`NextPaymentsCard`). Sin cuentas no se dibuja.
 */
export function BankTransferDetails({ accounts }: BankTransferDetailsProps) {
  /** Dato recién copiado (cuenta + CLABE o tarjeta), para el estado visual de su botón. */
  const [copied, setCopied] = useState<{ index: number; field: CopiedField } | null>(null);
  const visibleAccounts = accounts.filter((account) => account.clabeNumber.trim());
  if (visibleAccounts.length === 0) return null;
  const isMultiAccount = visibleAccounts.length > 1;

  /** Copia solo los dígitos (sin los espacios del formato). */
  const handleCopy = async (index: number, field: CopiedField, value: string): Promise<void> => {
    const success = await copyToClipboard(value.replace(/\s+/g, ""));
    if (success) {
      setCopied({ index, field });
      setTimeout(() => setCopied(null), 2000);
      toast.success(COPY_TEXT[field].toast, {
        description: "Abre la app de tu banco y pégalo para transferir.",
      });
    } else {
      toast.error("Error al copiar", { description: COPY_TEXT[field].error });
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-slate-50 p-4 transition-all">
      <div className="mb-3 flex items-center gap-2">
        <Building2 className="h-4 w-4 shrink-0 text-indigo-600" />
        <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
          Transferencia Bancaria
        </h3>
      </div>
      {isMultiAccount && (
        <p className="mb-3 text-xs text-slate-500">
          Puedes transferir a cualquiera de estas cuentas.
        </p>
      )}

      <ul className="space-y-3">
        {visibleAccounts.map((account, index) => {
          const bankName = formatBankNameForDisplay(account.bankName);
          const accountHolder = formatAccountHolderForDisplay(account.accountHolder);
          const accountLabel = isMultiAccount ? ` de la cuenta ${index + 1}` : "";
          const cardNumber = account.cardNumber?.trim() || null;
          return (
            <li
              key={`${index}-${account.clabeNumber}`}
              className="space-y-3 rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm"
              aria-label={isMultiAccount ? `Cuenta ${index + 1}: ${bankName}` : undefined}
            >
              <div className="space-y-2 text-xs">
                <div className="min-w-0">
                  <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                    Banco Receptor
                  </span>
                  <span className="block text-sm font-bold break-words text-slate-800">
                    {bankName}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                    Beneficiario
                  </span>
                  <span className="block text-sm font-bold break-words text-slate-800">
                    {accountHolder}
                  </span>
                </div>
              </div>

              <BankAccountRow
                label="CLABE Interbancaria"
                copyLabel={`CLABE Interbancaria${accountLabel}`}
                value={formatClabeForDisplay(account.clabeNumber)}
                field="CLABE"
                isCopied={copied?.index === index && copied.field === "CLABE"}
                onCopy={() => handleCopy(index, "CLABE", account.clabeNumber)}
              />
              {cardNumber && (
                <BankAccountRow
                  label="Número de tarjeta"
                  copyLabel={`número de tarjeta${accountLabel}`}
                  value={formatCardNumberForDisplay(cardNumber)}
                  field="CARD"
                  isCopied={copied?.index === index && copied.field === "CARD"}
                  onCopy={() => handleCopy(index, "CARD", cardNumber)}
                />
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-2.5 text-xs text-slate-600 not-italic">
        <strong className="font-semibold text-slate-700">Importante:</strong> En el concepto de pago
        escribe tu nombre o tu WhatsApp para identificar tu depósito rápido.
      </p>
    </div>
  );
}
