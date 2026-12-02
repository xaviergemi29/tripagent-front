"use client";

import { BedDouble, Check, MapPin, Phone } from "lucide-react";
import { MinorBadge } from "@/components/shared/MinorTravelAlert";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatBoardingRoom } from "@/features/boarding/utils/boarding.util";
import { BookingGroupMarker } from "@/features/tour-dashboard/components/booking-group/BookingGroupMarker";
import { formatCurrency } from "@/shared/utils/currency.util";
import { buildTelUrl } from "@/shared/utils/phone.util";
import { buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import { formatInstantTime, formatPickupTime } from "@/shared/utils/tour-date.util";
import {
  buildStaffContactMessage,
  getStaffAccountState,
  getStaffContactTarget,
  type StaffShareRow,
} from "../utils/staff-share-view.util";

const ACTION_BASE =
  "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors";

interface StaffPassengerCardProps {
  row: StaffShareRow;
  agencyName: string;
  tourTitle: string;
  /** Hay pasajeros en más de un hotel: la habitación lleva el nombre del hotel. */
  withHotel: boolean;
  /** Sin callback (tour cerrado, Solo Lectura o enlace reemplazado) el pase de lista es de consulta. */
  onToggleBoarding?: (row: StaffShareRow, boarded: boolean) => void;
  /** Con asiento y vehículo, el asiento lleva al croquis y lo resalta. */
  onShowSeat?: (seatLabel: string) => void;
  className?: string;
}

/** Estado de cuenta de la reserva en una línea: liquidado, anticipo cubierto o pendiente. */
function AccountBadge({ row }: { row: StaffShareRow }) {
  const { passenger } = row;
  const state = getStaffAccountState(passenger);
  const debt = formatCurrency(passenger.bookingBalance, { currency: passenger.currency });

  if (state === "PAID") {
    return (
      <Badge className="border border-emerald-200 bg-emerald-50 text-emerald-700">Liquidado</Badge>
    );
  }
  if (state === "DEPOSIT_COVERED") {
    return (
      <Badge className="border border-indigo-200 bg-indigo-50 text-indigo-700">
        {passenger.isTitular ? `Anticipo cubierto · Debe ${debt}` : `Saldo del grupo: Debe ${debt}`}
      </Badge>
    );
  }
  return (
    <Badge className="border border-dashed border-amber-500 bg-amber-50 text-amber-800">
      Pendiente de anticipo · Debe {debt}
    </Badge>
  );
}

/**
 * Tarjeta única del pase de lista del enlace de staff (360–390 px, una mano): asiento, identidad y
 * grupo, punto y habitación, estado de cuenta, contacto con un toque y marca de abordaje.
 */
export function StaffPassengerCard({
  row,
  agencyName,
  tourTitle,
  withHotel,
  onToggleBoarding,
  onShowSeat,
  className,
}: StaffPassengerCardProps) {
  const { passenger, point } = row;
  const isBoarded = passenger.boardedAt !== null;
  const target = getStaffContactTarget(passenger);
  const contactSuffix = target?.isHolder ? " titular" : "";
  const whatsappUrl = target
    ? buildWhatsAppUrl(target.phone, {
        message: buildStaffContactMessage(row, target, { agencyName, tourTitle }),
      })
    : null;
  const telUrl = target ? buildTelUrl(target.phone) : undefined;

  const seatBadgeClass =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-base font-bold text-slate-700";

  return (
    <li
      data-boarding-key={passenger.boardingKey}
      className={cn(
        "space-y-3 rounded-2xl border p-3 transition-colors",
        isBoarded ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-white",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {onShowSeat && passenger.seatLabel ? (
          <button
            type="button"
            aria-label={`Ver asiento ${passenger.seatLabel} en el croquis del vehículo`}
            onClick={() => onShowSeat(passenger.seatLabel as string)}
            className={cn(seatBadgeClass, "hover:bg-indigo-100 hover:text-indigo-700")}
          >
            {passenger.seatLabel}
          </button>
        ) : (
          <span
            className={seatBadgeClass}
            aria-label={passenger.seatLabel ? `Asiento ${passenger.seatLabel}` : "Sin asiento"}
          >
            {passenger.seatLabel ?? "—"}
          </span>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-base font-semibold text-slate-900">
            <span className="break-words">{passenger.fullName}</span>
            {passenger.isMinor && <MinorBadge className="shrink-0" />}
          </p>
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
            <BookingGroupMarker bookingId={passenger.groupKey} holderName={passenger.holderName} />
            <span className="truncate">
              {passenger.isTitular
                ? `Titular${row.groupSize > 1 ? ` · Grupo de ${row.groupSize}` : ""}`
                : `Acompañante de ${passenger.holderName}`}
            </span>
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              {point
                ? `[${point.code}] ${point.location}${point.time ? ` · ${formatPickupTime(point.time)}` : ""}`
                : "Sin punto"}
            </span>
            {passenger.rooms.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {passenger.rooms.map((room) => formatBoardingRoom(room, withHotel)).join(", ")}
              </span>
            )}
          </div>
          <AccountBadge row={row} />
        </div>
      </div>

      {target && whatsappUrl && (
        <div className="flex gap-2">
          <a
            href={telUrl}
            aria-label={`Llamar${contactSuffix} a ${passenger.fullName}`}
            className={cn(
              ACTION_BASE,
              "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            <Phone className="h-4 w-4" aria-hidden /> Llamar{contactSuffix}
          </a>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp${contactSuffix} a ${passenger.fullName}`}
            className={cn(
              ACTION_BASE,
              "border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50",
            )}
          >
            <WhatsAppIcon className="h-4 w-4" /> WhatsApp{contactSuffix}
          </a>
        </div>
      )}

      <button
        type="button"
        disabled={!onToggleBoarding}
        aria-pressed={isBoarded}
        aria-label={
          isBoarded
            ? `Quitar abordaje de ${passenger.fullName}`
            : `Marcar abordaje de ${passenger.fullName}`
        }
        onClick={() => onToggleBoarding?.(row, !isBoarded)}
        className={cn(
          "flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
          isBoarded
            ? "border-emerald-600 bg-emerald-600 text-white"
            : "border-slate-300 bg-white text-slate-900 hover:border-indigo-400",
        )}
      >
        {isBoarded && passenger.boardedAt ? (
          <>
            <Check className="h-5 w-5 stroke-[3]" aria-hidden />
            Abordó · {formatInstantTime(passenger.boardedAt, "America/Mexico_City")}
          </>
        ) : (
          "Marcar abordaje"
        )}
      </button>
    </li>
  );
}
