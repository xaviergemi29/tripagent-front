"use client";

import { useEffect } from "react";
import { forgetRegistrationData } from "../utils/registration-storage.util";

/**
 * Se monta en los estados del Magic Link posteriores al registro (pago, pase, cancelada): la reserva
 * ya no espera registro, así que el borrador y la sesión del titular de este token se borran del
 * navegador. Solo limpia un sistema externo (no deriva estado) y no dibuja nada.
 */
export function RegistrationDataCleanup({ token }: { token: string }) {
  useEffect(() => {
    forgetRegistrationData(token);
  }, [token]);
  return null;
}
