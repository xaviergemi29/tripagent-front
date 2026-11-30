"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFormState, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ApiError } from "@/lib/api-client";
import { LODGING_LIMITS } from "@/shared/constants/domain.constants";
import { parseStoredPhone } from "@/shared/utils/phone.util";
import { useUpdateLodgingHotel } from "../../hooks/useLodging";
import {
  editLodgingHotelFormSchema,
  toUpdateLodgingHotelInput,
  type EditLodgingHotelFormInput,
  type LodgingHotelOutput,
} from "../../schemas/lodging.schema";
import { HotelOptionalFields } from "./HotelOptionalFields";

interface EditHotelModalProps {
  /** Hotel a editar; sin él el modal está cerrado. */
  hotel: LodgingHotelOutput | null;
  onClose: () => void;
  tourId: string;
}

/** Edita nombre, teléfono, horarios y fechas del hotel activo. */
export function EditHotelModal({ hotel, onClose, tourId }: EditHotelModalProps) {
  const { mutate, isPending, error, reset } = useUpdateLodgingHotel(tourId);

  const close = () => {
    reset();
    onClose();
  };

  return (
    <Dialog open={hotel !== null} onOpenChange={(open) => !open && !isPending && close()}>
      <DialogContent className="flex max-h-[90dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-0 shadow-2xl sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-slate-100 p-6 pb-5 text-left">
          <DialogTitle className="text-xl font-bold tracking-tight text-slate-900">
            Editar hotel
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-slate-500">
            Deja un campo vacío para quitar ese dato
          </DialogDescription>
        </DialogHeader>
        {hotel && (
          <EditHotelForm
            hotel={hotel}
            isSubmitting={isPending}
            serverError={error}
            onCancel={close}
            onSubmit={(values) =>
              mutate(
                { hotelId: hotel.id, ...toUpdateLodgingHotelInput(values) },
                { onSuccess: close },
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface EditHotelFormProps {
  hotel: LodgingHotelOutput;
  isSubmitting: boolean;
  serverError: ApiError | null;
  onCancel: () => void;
  onSubmit: (values: EditLodgingHotelFormInput) => void;
}

function EditHotelForm({
  hotel,
  isSubmitting,
  serverError,
  onCancel,
  onSubmit,
}: EditHotelFormProps) {
  const stored = parseStoredPhone(hotel.phone);
  const { register, handleSubmit, setValue, control } = useForm<EditLodgingHotelFormInput>({
    resolver: zodResolver(editLodgingHotelFormSchema),
    values: {
      name: hotel.name,
      phone: stored.nationalNumber,
      phoneCountry: stored.country,
      checkInNotes: hotel.checkInNotes ?? "",
      stayNotes: hotel.stayNotes ?? "",
    },
    resetOptions: { keepDirtyValues: true },
  });
  const { errors } = useFormState({ control });
  const phoneCountry = useWatch({ control, name: "phoneCountry" });

  // Errores del servidor junto al campo: `issues` por `path`; el 409 de nombre repetido, en el nombre.
  const issueFor = (field: string) =>
    serverError?.issues?.find((issue) => issue.path[0] === field)?.message;
  const nameServerError = serverError?.status === 409 ? serverError.message : issueFor("name");
  const otherServerError =
    serverError && !nameServerError && !serverError.issues?.length
      ? serverError.message
      : undefined;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <div className="space-y-2">
          <Label htmlFor="edit-hotel-name" className="text-sm font-medium text-slate-700">
            Nombre del hotel <span className="text-red-500">*</span>
          </Label>
          <Input
            id="edit-hotel-name"
            type="text"
            autoComplete="off"
            maxLength={LODGING_LIMITS.hotelNameMax}
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.name || nameServerError) || undefined}
            className="h-11 w-full rounded-xl border-slate-200 px-3.5 text-base text-slate-900"
            {...register("name")}
          />
          {(errors.name?.message || nameServerError) && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.name?.message ?? nameServerError}
            </p>
          )}
        </div>
        <HotelOptionalFields
          idPrefix="edit-hotel"
          disabled={isSubmitting}
          phone={{
            registration: register("phone"),
            country: phoneCountry,
            onCountryChange: (country) =>
              setValue("phoneCountry", country, { shouldDirty: true, shouldValidate: true }),
            error: errors.phone?.message ?? issueFor("phone"),
          }}
          checkIn={{
            registration: register("checkInNotes"),
            error: errors.checkInNotes?.message ?? issueFor("checkInNotes"),
          }}
          stay={{
            registration: register("stayNotes"),
            error: errors.stayNotes?.message ?? issueFor("stayNotes"),
          }}
        />
        {otherServerError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {otherServerError}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 p-4 sm:p-6">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
          className="h-10 rounded-xl px-4 text-sm font-medium"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-10 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          {isSubmitting ? "Guardando..." : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
