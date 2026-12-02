import { toE164 } from "@/shared/utils/phone.util";
import { PASSENGER_TYPE } from "@/shared/constants/domain.constants";
import type {
  DirectEnrollmentCompanionFormInput,
  DirectEnrollmentFormInput,
  DirectEnrollmentInput,
} from "../schemas/direct-enrollment.schema";

/** Texto vacío → `undefined`: la API no recibe campos en blanco. */
const orUndefined = (value: string | undefined): string | undefined => value?.trim() || undefined;

type EnrollmentCompanionInput = DirectEnrollmentInput["companions"][number];

const buildCompanion = (
  companion: DirectEnrollmentCompanionFormInput,
  {
    hasBoardingPoints,
    titularHasEmergency,
  }: { hasBoardingPoints: boolean; titularHasEmergency: boolean },
): EnrollmentCompanionInput => {
  const whatsapp = toE164(companion.whatsapp, companion.whatsappCountry) ?? undefined;
  const emergencyPhone = toE164(companion.emergencyContactPhone, companion.emergencyContactCountry);
  const ownEmergency = !companion.inheritEmergencyContact && emergencyPhone;

  return {
    fullName: companion.fullName,
    passengerType: companion.passengerType,
    birthDate: companion.birthDate,
    ...(whatsapp && { whatsapp, whatsappCountry: companion.whatsappCountry }),
    // El correo solo se captura en adultos.
    ...(companion.passengerType === PASSENGER_TYPE.ADULT &&
      orUndefined(companion.email) && { email: orUndefined(companion.email) }),
    // Punto de abordaje: heredar o elegir uno, nunca ambos; sin puntos en el tour, ninguno.
    ...(hasBoardingPoints &&
      (companion.inheritBoardingPoint
        ? { inheritTitularBoardingPoint: true }
        : { boardingPoint: companion.boardingPoint })),
    // Emergencia: heredar (solo si el titular tiene una) o la propia, nunca ambas.
    ...(companion.inheritEmergencyContact && titularHasEmergency
      ? { inheritTitularEmergencyContact: true }
      : ownEmergency && {
          emergencyContactName: companion.emergencyContactName,
          emergencyContactPhone: emergencyPhone,
          emergencyContactCountry: companion.emergencyContactCountry,
        }),
  };
};

/** Formulario del operador → cuerpo de `POST /bookings/:tourId/direct-enrollment` (E.164, sin campos vacíos). */
export function buildDirectEnrollmentInput(
  form: DirectEnrollmentFormInput,
  { tourId, hasBoardingPoints }: { tourId: string; hasBoardingPoints: boolean },
): DirectEnrollmentInput {
  const { titular, companions } = form;
  const emergencyPhone = toE164(titular.emergencyContactPhone, titular.emergencyContactCountry);
  const titularHasEmergency = Boolean(emergencyPhone && titular.emergencyContactName);

  return {
    tourId,
    titular: {
      fullName: titular.fullName,
      whatsapp: toE164(titular.whatsapp, titular.whatsappCountry) ?? titular.whatsapp,
      whatsappCountry: titular.whatsappCountry,
      birthDate: titular.birthDate,
      ...(hasBoardingPoints && { boardingPoint: titular.boardingPoint }),
      ...(orUndefined(titular.email) && { email: orUndefined(titular.email) }),
      ...(titularHasEmergency && {
        emergencyContactName: titular.emergencyContactName,
        emergencyContactPhone: emergencyPhone ?? undefined,
        emergencyContactCountry: titular.emergencyContactCountry,
      }),
    },
    companions: companions.map((companion) =>
      buildCompanion(companion, { hasBoardingPoints, titularHasEmergency }),
    ),
  };
}

/** Lugares que ocupa el grupo y cuántos acompañantes caben (máximo 9). */
export const getMaxCompanions = (freeSeatsCount: number, hardMax = 9): number =>
  Math.max(0, Math.min(hardMax, freeSeatsCount - 1));
