"use client";

import { toast } from "sonner";
import type { StaffShareGateOutput } from "../schemas/staff-share.schema";
import {
  isStaffTokenInvalid,
  useSetStaffShareBoarding,
  useStaffAccess,
  useStaffShareData,
} from "../hooks/useStaffShareAccess";
import type { StaffShareRow } from "../utils/staff-share-view.util";
import { StaffPinGateCard } from "./StaffPinGateCard";
import { StaffShareBoard } from "./StaffShareBoard";

interface StaffShareViewProps {
  token: string;
  /** Lo único que trae el servidor sin PIN: agencia, tour y vigencia. */
  gate: StaffShareGateOutput;
}

/**
 * Contenido de `/s/[token]`. Sin acceso vigente en este navegador pide el PIN (`StaffPinGateCard`);
 * con él pide el croquis y los pasajeros con `X-Staff-Token` y los refresca cada 15 s. Recibe solo
 * datos planos del Server Component: ninguna función como prop.
 */
export function StaffShareView({ token, gate }: StaffShareViewProps) {
  const access = useStaffAccess(token);
  const query = useStaffShareData(token, access?.staffAccessToken ?? null);

  if (access === undefined) {
    return (
      <p role="status" className="py-12 text-center text-sm text-slate-500">
        Cargando…
      </p>
    );
  }
  if (access === null) {
    return <StaffPinGateCard token={token} accessExpired={isStaffTokenInvalid(query.error)} />;
  }

  return (
    <StaffShareContent
      token={token}
      staffAccessToken={access.staffAccessToken}
      gate={gate}
      query={query}
    />
  );
}

function StaffShareContent({
  token,
  staffAccessToken,
  gate,
  query,
}: StaffShareViewProps & {
  staffAccessToken: string;
  query: ReturnType<typeof useStaffShareData>;
}) {
  const { mutate } = useSetStaffShareBoarding(token, staffAccessToken);

  const toggleBoarding = (row: StaffShareRow, boarded: boolean) => {
    const id = row.passenger.boardingKey;
    mutate({ id, boarded });
    toast(
      boarded ? `${row.passenger.fullName} abordó` : `Abordaje quitado a ${row.passenger.fullName}`,
      {
        duration: 5000,
        action: { label: "Deshacer", onClick: () => mutate({ id, boarded: !boarded }) },
      },
    );
  };

  if (!query.data) {
    if (query.isError) {
      return (
        <p
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          {query.error.status === 404
            ? "Este enlace ya venció o fue reemplazado por uno nuevo. Pide el enlace actualizado a la agencia."
            : "No pudimos cargar la lista de abordaje. Revisa tu conexión e inténtalo de nuevo."}
        </p>
      );
    }
    return (
      <p role="status" className="py-12 text-center text-sm text-slate-500">
        Cargando lista de abordaje de {gate.tour.title}…
      </p>
    );
  }

  return (
    <StaffShareBoard
      data={query.data}
      isLinkGone={query.error?.status === 404}
      onToggleBoarding={toggleBoarding}
    />
  );
}
