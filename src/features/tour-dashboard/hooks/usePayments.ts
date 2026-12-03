import { apiClient, ApiError } from "@/lib/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  PaymentInput,
  PaymentOutput,
  VoidPaymentInput,
  VoidPaymentOutput,
} from "../schemas/payment.schema";
import { invalidateBookingChange } from "@/shared/api/invalidate-booking-change";
import { PAYMENT_TYPE } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";

const createPaymentApi = ({ bookingId, payload: data }: PaymentInput): Promise<PaymentOutput> => {
  return apiClient.post<PaymentOutput, never>(`/payments/${bookingId}/payments`, data);
};

const voidPaymentApi = ({ bookingId, paymentId, data }: VoidPaymentInput): Promise<unknown> => {
  return apiClient.post<VoidPaymentOutput, never>(
    `/payments/${bookingId}/payments/${paymentId}/void`,
    data,
  );
};

interface CreatePaymentOptions {
  /** Acción del toast de un abono: descargar el estado de cuenta PDF de esa reserva. */
  onDownloadStatement?: (bookingId: string) => void;
}

export const useCreatePayment = (tourId: string, options: CreatePaymentOptions = {}) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createPaymentApi,
    onSuccess: (_data, { bookingId, payload }) => {
      invalidateBookingChange(queryClient, tourId);
      const amount = formatCurrency(payload.amount, { currency: payload.currency });
      if (payload.type === PAYMENT_TYPE.REFUND) {
        toast.success(`Devolución de ${amount} registrada`);
        return;
      }
      const { onDownloadStatement } = options;
      toast.success(`Abono de ${amount} registrado`, {
        action: onDownloadStatement
          ? { label: "Descargar estado de cuenta", onClick: () => onDownloadStatement(bookingId) }
          : undefined,
      });
    },
    onError: (error: ApiError, { payload }) => {
      toast.error(
        payload.type === PAYMENT_TYPE.REFUND
          ? "No se pudo registrar la devolución"
          : "No se pudo registrar el abono",
        {
          description: error.message || "Revisa los datos e intenta de nuevo.",
        },
      );
    },
  });
};

export const useVoidPayment = (tourId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: voidPaymentApi,
    onSuccess: () => {
      invalidateBookingChange(queryClient, tourId);
      toast.success("Abono anulado exitosamente");
    },
    onError: (error: ApiError) => {
      toast.error("Error al anular el abono", {
        description: error.message || "No se pudo anular el registro.",
      });
    },
  });
};
