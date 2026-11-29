"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Info } from "lucide-react";

interface ExpiredSessionNoticeProps {
  /** `true` cuando el usuario ya empezó a iniciar sesión o hay un error de credenciales. */
  dismissed?: boolean;
}

/**
 * Aviso informativo de `/login?expired=true` (el interceptor 401 o un logout fallido redirigen aquí).
 * El parámetro se lee una sola vez al montar y se limpia de la URL, así que recargar no repite el
 * aviso. Usa `role="status"`: el único `role="alert"` del login es el error de credenciales.
 * Debe renderizarse dentro de `<Suspense>` (usa `useSearchParams`).
 */
export function ExpiredSessionNotice({ dismissed = false }: ExpiredSessionNoticeProps) {
  const searchParams = useSearchParams();
  // Se captura al montar: `replaceState` actualiza `useSearchParams` y haría desaparecer el aviso.
  const [expired] = useState(() => searchParams.get("expired") === "true");

  useEffect(() => {
    if (expired) window.history.replaceState(null, "", "/login");
  }, [expired]);

  if (!expired || dismissed) return null;

  return (
    <div
      role="status"
      className="animate-in fade-in-50 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 duration-200"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
      <p>Tu sesión se cerró por seguridad o inactividad. Vuelve a iniciar sesión para continuar.</p>
    </div>
  );
}
