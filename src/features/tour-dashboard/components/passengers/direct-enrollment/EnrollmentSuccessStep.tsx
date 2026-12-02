"use client";

import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { WhatsAppIcon } from "@/components/shared/WhatsAppIcon";
import { PASSENGER_TYPE } from "@/shared/constants/domain.constants";
import { formatCurrency } from "@/shared/utils/currency.util";
import { copyToClipboard } from "@/shared/utils/clipboard";
import { buildMagicLinkUrl, buildWhatsAppUrl } from "@/shared/utils/share-links.util";
import type { DirectEnrollmentOutput } from "../../../schemas/direct-enrollment.schema";

interface EnrollmentSuccessStepProps {
  result: DirectEnrollmentOutput;
  /** WhatsApp del titular en E.164, para enviarle el enlace. */
  titularWhatsapp: string | null;
  onClose: () => void;
}

export function EnrollmentSuccessStep({
  result,
  titularWhatsapp,
  onClose,
}: EnrollmentSuccessStepProps) {
  const magicLink = buildMagicLinkUrl(result.token);
  const isConfirmed = result.status === "CONFIRMED";

  const handleCopy = async (): Promise<void> => {
    if (await copyToClipboard(magicLink)) {
      toast.success("Enlace copiado al portapapeles");
    } else {
      toast.error("Error al copiar", { description: "Por favor, copia el enlace manualmente." });
    }
  };

  const handleWhatsApp = (): void => {
    const message = `¡Hola ${result.titular.fullName}! Ya quedaste inscrito en el viaje. Aquí puedes ver tu estado de cuenta y tu pase de abordaje: ${magicLink}`;
    window.open(buildWhatsAppUrl(titularWhatsapp, { message }), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
        <Check className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h4 className="text-lg font-bold text-slate-900">¡Viajeros inscritos en el tour!</h4>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900">
            {result.totalPassengers} {result.totalPassengers === 1 ? "viajero" : "viajeros"}
          </span>
          <Badge
            className={
              isConfirmed ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
            }
          >
            {isConfirmed ? "Confirmada" : "Pendiente de anticipo"}
          </Badge>
        </div>
        <ul className="space-y-1 text-sm text-slate-700">
          <li>
            {result.titular.fullName} <span className="text-slate-400">· Titular</span>
          </li>
          {result.companions.map((companion) => (
            <li key={companion.travelerId}>
              {companion.fullName}{" "}
              <span className="text-slate-400">
                · Acompañante {companion.passengerType === PASSENGER_TYPE.CHILD ? "(Menor)" : ""}
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-slate-100 pt-2 text-xs text-slate-600">
          Total {formatCurrency(result.totalPrice, { currency: result.currency })} · Anticipo{" "}
          {formatCurrency(result.requiredDeposit, { currency: result.currency })}
        </p>
        <p className="text-xs text-slate-500">
          {isConfirmed
            ? "Los asientos ya se pueden asignar en el croquis del vehículo."
            : "Los asientos en el croquis del vehículo se asignan cuando se cubra el anticipo."}
        </p>
      </div>

      <Input
        readOnly
        value={magicLink}
        aria-label="Enlace del viajero"
        className="bg-slate-50 font-mono text-xs text-slate-600 focus-visible:ring-0"
      />

      <div className="flex flex-col gap-2.5">
        <Button
          type="button"
          onClick={handleWhatsApp}
          disabled={!titularWhatsapp}
          className="h-11 w-full border-none bg-[#25D366] font-bold text-white hover:bg-[#1DA851]"
        >
          <WhatsAppIcon className="mr-2 h-5 w-5 fill-current" />
          Enviar enlace por WhatsApp
        </Button>
        {!titularWhatsapp && (
          <p className="text-xs text-slate-500">
            No hay un WhatsApp válido del titular. Puedes compartirle el acceso con «Copiar enlace».
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={handleCopy}
          className="h-11 w-full font-semibold text-slate-700"
        >
          <Copy className="mr-2 h-4 w-4 text-slate-500" /> Copiar enlace
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} className="h-11 w-full">
          Cerrar
        </Button>
      </div>
    </div>
  );
}
