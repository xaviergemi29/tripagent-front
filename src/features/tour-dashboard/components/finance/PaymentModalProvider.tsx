"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { Currency } from "@/shared/constants/domain.constants";
import type { PaymentModalTarget } from "@/features/tour-dashboard/utils/payment-modal.util";
import { RegisterPaymentModal } from "./RegisterPaymentModal";

interface PaymentModalContextValue {
  /** Abre «Registrar abono» o «Registrar devolución» para una reserva. */
  openPayment: (target: PaymentModalTarget) => void;
}

const PaymentModalContext = createContext<PaymentModalContextValue | null>(null);

/**
 * Acceso al modal compartido. Sin proveedor devuelve `null`: quien lo usa oculta su botón (así
 * una pieza suelta nunca ofrece una acción que no puede abrir).
 */
export function usePaymentModal(): PaymentModalContextValue | null {
  return useContext(PaymentModalContext);
}

interface PaymentModalProviderProps {
  tourId: string;
  tourCurrency?: Currency;
  /** La cuenta puede escribir (fuera de Modo Solo Lectura por suscripción). */
  canWrite?: boolean;
  /** Tour FINALIZADO o CANCELADO. */
  isTourClosed?: boolean;
  /** Acción del toast de éxito: descargar el estado de cuenta PDF de la reserva. */
  onDownloadStatement?: (bookingId: string) => void;
  children: ReactNode;
}

/**
 * Una sola instancia de `RegisterPaymentModal` para el Centro de Control: la abren el botón directo
 * de la fila (escritorio) y de la tarjeta (celular), el Drawer financiero (abono, devolución y
 * "Anular y volver a capturar") y el panel de reembolsos. Las guardias (`getPaymentBlockReason`)
 * combinan las del contenedor con las de la reserva.
 */
export function PaymentModalProvider({
  tourId,
  tourCurrency,
  canWrite = true,
  isTourClosed = false,
  onDownloadStatement,
  children,
}: PaymentModalProviderProps) {
  const [target, setTarget] = useState<PaymentModalTarget | null>(null);

  return (
    <PaymentModalContext.Provider value={{ openPayment: setTarget }}>
      {children}
      {target && (
        <RegisterPaymentModal
          // Cada apertura parte de cero (otra reserva, otro modo o una corrección).
          key={`${target.bookingId}-${target.mode}-${target.correctionData?.amount ?? ""}`}
          isOpen
          onClose={() => setTarget(null)}
          tourId={tourId}
          tourCurrency={tourCurrency}
          bookingId={target.bookingId}
          balance={target.balance}
          mode={target.mode}
          holderName={target.holderName}
          summary={target.summary}
          deposit={target.deposit}
          recentPayments={target.payments}
          correctionData={target.correctionData}
          canWrite={canWrite}
          isTourClosed={isTourClosed || Boolean(target.isTourClosed)}
          isBookingCancelled={target.isBookingCancelled}
          onDownloadStatement={onDownloadStatement}
        />
      )}
    </PaymentModalContext.Provider>
  );
}
