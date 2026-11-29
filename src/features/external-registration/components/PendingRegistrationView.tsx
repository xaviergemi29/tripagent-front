"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { PublicBookingLayout } from "@/components/layout/public/PublicBookingLayout";
import { TourRegistrationView } from "./TourRegistrationView";
import { TourSummaryCard } from "./TourSummaryCard";
import { HolderVerificationCard } from "./HolderVerificationCard";
import {
  clearHolderSession,
  parseHolderSession,
  readHolderSessionSnapshot,
  saveHolderSession,
  subscribeHolderSession,
} from "../utils/registration-storage.util";

/** En el servidor no hay `localStorage`: se dibuja un aviso de carga, nunca la tarjeta por un instante. */
const SERVER_SNAPSHOT = "__server__";

type RegistrationProps = Omit<
  ComponentProps<typeof TourRegistrationView>,
  "prefillData" | "holderAccessToken" | "onHolderSessionExpired"
>;

interface PendingRegistrationViewProps extends RegistrationProps {
  /** Nombre del titular enmascarado (`holderHint` de `validate`); "" sin titular activo. */
  holderHint?: { maskedName: string } | null;
  /** País del teléfono de la agencia (`meta.agency.phoneCountry`). */
  agencyPhoneCountry?: string | null;
}

/**
 * `PENDING_REGISTRATION` del Magic Link. Antes de mostrar o capturar datos personales, el titular
 * confirma su WhatsApp (`HolderVerificationCard`). La sesión se recuerda 24 h en el navegador; si la
 * API la rechaza (401 `HOLDER_TOKEN_INVALID`) se borra y se vuelve a la tarjeta.
 */
export function PendingRegistrationView({
  holderHint,
  agencyPhoneCountry,
  ...registrationProps
}: PendingRegistrationViewProps) {
  const { token, tourInfo, agencyName, agencyLogoPath, agencyPhone } = registrationProps;
  const snapshot = useSyncExternalStore(
    subscribeHolderSession,
    () => readHolderSessionSnapshot(token),
    () => SERVER_SNAPSHOT,
  );
  const session = snapshot === SERVER_SNAPSHOT ? null : parseHolderSession(snapshot);

  if (session) {
    return (
      <TourRegistrationView
        // Una verificación nueva arranca el formulario desde cero (con el borrador, si lo hay).
        key={session.holderAccessToken}
        {...registrationProps}
        prefillData={session.prefillData}
        holderAccessToken={session.holderAccessToken}
        onHolderSessionExpired={() => clearHolderSession(token)}
      />
    );
  }

  return (
    <PublicBookingLayout
      headerProps={{
        agencyName,
        agencyLogoPath,
        statusBadgeText: "Registro de viajeros",
        statusVariant: "brand",
        tourTitle: tourInfo.title,
        departureDate: tourInfo.departureDateTime,
      }}
      footerProps={{
        agencyName,
        agencyWhatsApp: agencyPhone,
        whatsappMessage: `Hola, tengo dudas con el registro de mi reservación para "${tourInfo.title}".`,
      }}
    >
      <div className="space-y-5">
        <TourSummaryCard
          tour={{
            priceTotalPerPassenger: tourInfo.priceTotalPerPassenger || 0,
            depositPerPassenger: tourInfo.depositPerPassenger,
            currency: tourInfo.currency,
          }}
          lockedSeatsCount={tourInfo.reservedSeats || 1}
        />
        {snapshot === SERVER_SNAPSHOT ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 py-10 text-base text-slate-600"
          >
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden="true" />
            Cargando tu reservación...
          </div>
        ) : (
          <HolderVerificationCard
            token={token}
            maskedName={holderHint?.maskedName ?? ""}
            agencyName={agencyName}
            agencyPhone={agencyPhone}
            agencyPhoneCountry={agencyPhoneCountry}
            tourTitle={tourInfo.title}
            onVerified={(verified) => saveHolderSession(token, verified)}
          />
        )}
      </div>
    </PublicBookingLayout>
  );
}
