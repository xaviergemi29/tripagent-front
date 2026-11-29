import { z } from "zod";

/**
 * Estado de cuenta del cliente (`statement` del Magic Link en PENDING_PAYMENT, PARTIAL_PAYMENT, PAID
 * y CANCELLED). Lo calcula la API con el libro contable de la reserva:
 * conceptos (lugares × precio pactado + cargos = total) y caja (abonos − devoluciones = pagado
 * neto); `balance` > 0 por pagar, < 0 saldo a favor. Sin nombres de pasajeros ni ids de cargos.
 */
export const bookingStatementOutputSchema = z.object({
  concepts: z.object({
    seats: z.number(),
    unitPrice: z.number(),
    baseActive: z.number(),
    charges: z.array(
      z.object({
        type: z.string(),
        amount: z.number(),
        createdAt: z.string(),
      }),
    ),
    totalObligation: z.number(),
  }),
  cash: z.object({
    paymentsTotal: z.number(),
    refundsTotal: z.number(),
    netPaid: z.number(),
  }),
  balance: z.number(),
});

export type BookingStatementOutput = z.output<typeof bookingStatementOutputSchema>;
