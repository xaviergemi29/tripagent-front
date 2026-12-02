import { z } from "zod";
import { phoneCountrySchema, refinePhone } from "@/shared/schemas/phone.schema";
import { CURRENCIES, PASSENGER_TYPE, PASSENGER_TYPES } from "@/shared/constants/domain.constants";
import { isSamePhone, toE164 } from "@/shared/utils/phone.util";
import { getTodayInMexico, hasReachedAge, MINOR_HOLDER_ERROR } from "@/shared/utils/tour-date.util";

/** Acompañantes máximos de una inscripción directa (espejo de la API: 10 viajeros por grupo). */
export const DIRECT_ENROLLMENT_MAX_COMPANIONS = 9;

export const ENROLLED_IN_TOUR_MESSAGE = "Esta persona ya cuenta con un lugar activo en este tour";

const ADULT_AGE = 18;

// ============================================================================
// Formulario (lo que captura el operador)
// ============================================================================
const birthDateField = z
  .string()
  .min(1, "Selecciona la fecha de nacimiento")
  .refine((value) => value <= getTodayInMexico(), "La fecha de nacimiento no puede ser futura");

const optionalEmail = z.union([z.literal(""), z.email("Correo electrónico inválido").trim()]);

const titularFormSchema = z.object({
  whatsapp: z.string().trim(),
  whatsappCountry: phoneCountrySchema,
  fullName: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres"),
  birthDate: birthDateField,
  email: optionalEmail,
  emergencyContactName: z.string().trim(),
  emergencyContactPhone: z.string().trim(),
  emergencyContactCountry: phoneCountrySchema,
  boardingPoint: z.string(),
  /** Lo marca la búsqueda: la persona ya tiene un lugar activo en este tour. No se envía. */
  isEnrolled: z.boolean(),
});

const companionFormSchema = z.object({
  passengerType: z.enum(PASSENGER_TYPES),
  whatsapp: z.string().trim(),
  whatsappCountry: phoneCountrySchema,
  fullName: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres"),
  birthDate: birthDateField,
  email: optionalEmail,
  inheritEmergencyContact: z.boolean(),
  emergencyContactName: z.string().trim(),
  emergencyContactPhone: z.string().trim(),
  emergencyContactCountry: phoneCountrySchema,
  inheritBoardingPoint: z.boolean(),
  boardingPoint: z.string(),
  isEnrolled: z.boolean(),
});

interface DirectEnrollmentSchemaOptions {
  /** El tour tiene puntos de abordaje: el titular debe elegir uno (y cada acompañante, el suyo o heredarlo). */
  hasBoardingPoints: boolean;
}

/** Valida nombre y teléfono de emergencia: ambos o ninguno, y distinto al WhatsApp del titular. */
function refineEmergency(
  ctx: z.RefinementCtx,
  contact: {
    emergencyContactName: string;
    emergencyContactPhone: string;
    emergencyContactCountry: z.infer<typeof phoneCountrySchema>;
  },
  titularWhatsapp: string | null,
  basePath: (string | number)[],
): void {
  const hasName = contact.emergencyContactName.length > 0;
  const hasPhone = contact.emergencyContactPhone.length > 0;
  if (hasName !== hasPhone) {
    ctx.addIssue({
      code: "custom",
      path: [...basePath, hasName ? "emergencyContactPhone" : "emergencyContactName"],
      message: "Captura el nombre y el teléfono del contacto de emergencia, o ninguno de los dos",
    });
    return;
  }
  if (!hasPhone) return;
  refinePhone(
    ctx,
    contact.emergencyContactPhone,
    contact.emergencyContactCountry,
    [...basePath, "emergencyContactPhone"],
    "Ingresa un teléfono de emergencia",
  );
  const emergencyE164 = toE164(contact.emergencyContactPhone, contact.emergencyContactCountry);
  if (emergencyE164 && titularWhatsapp && isSamePhone(emergencyE164, titularWhatsapp)) {
    ctx.addIssue({
      code: "custom",
      path: [...basePath, "emergencyContactPhone"],
      message: "El contacto de emergencia debe ser distinto al WhatsApp del titular",
    });
  }
}

export function buildDirectEnrollmentFormSchema({
  hasBoardingPoints,
}: DirectEnrollmentSchemaOptions) {
  return z
    .object({
      titular: titularFormSchema,
      companions: z
        .array(companionFormSchema)
        .max(DIRECT_ENROLLMENT_MAX_COMPANIONS, "Una inscripción admite hasta 9 acompañantes"),
    })
    .superRefine((data, ctx) => {
      const { titular, companions } = data;

      // --- Titular ---
      refinePhone(
        ctx,
        titular.whatsapp,
        titular.whatsappCountry,
        ["titular", "whatsapp"],
        "Ingresa el WhatsApp del titular",
      );
      const titularPhone = toE164(titular.whatsapp, titular.whatsappCountry);
      if (titular.isEnrolled) {
        ctx.addIssue({
          code: "custom",
          path: ["titular", "whatsapp"],
          message: ENROLLED_IN_TOUR_MESSAGE,
        });
      }
      if (titular.birthDate && !hasReachedAge(titular.birthDate, ADULT_AGE)) {
        ctx.addIssue({
          code: "custom",
          path: ["titular", "birthDate"],
          message: MINOR_HOLDER_ERROR,
        });
      }
      refineEmergency(ctx, titular, titularPhone, ["titular"]);
      if (hasBoardingPoints && !titular.boardingPoint) {
        ctx.addIssue({
          code: "custom",
          path: ["titular", "boardingPoint"],
          message: "Elige el punto de abordaje",
        });
      }

      // --- Acompañantes ---
      const seenPhones: string[] = titularPhone ? [titularPhone] : [];
      companions.forEach((companion, index) => {
        const base = ["companions", index];
        const isAdult = companion.passengerType === PASSENGER_TYPE.ADULT;
        const hasPhone = companion.whatsapp.length > 0;

        if (isAdult || hasPhone) {
          refinePhone(
            ctx,
            companion.whatsapp,
            companion.whatsappCountry,
            [...base, "whatsapp"],
            "El WhatsApp es obligatorio para adultos",
          );
        }
        const phone = toE164(companion.whatsapp, companion.whatsappCountry);
        if (phone) {
          if (seenPhones.some((seen) => isSamePhone(seen, phone))) {
            ctx.addIssue({
              code: "custom",
              path: [...base, "whatsapp"],
              message: "Este WhatsApp está repetido dentro del grupo",
            });
          }
          seenPhones.push(phone);
        }
        if (companion.isEnrolled) {
          ctx.addIssue({
            code: "custom",
            path: [...base, "whatsapp"],
            message: ENROLLED_IN_TOUR_MESSAGE,
          });
        }
        if (companion.birthDate) {
          const reachedAdulthood = hasReachedAge(companion.birthDate, ADULT_AGE);
          if (isAdult && !reachedAdulthood) {
            ctx.addIssue({
              code: "custom",
              path: [...base, "birthDate"],
              message: "Una persona menor de 18 años debe registrarse como Menor",
            });
          } else if (!isAdult && reachedAdulthood) {
            ctx.addIssue({
              code: "custom",
              path: [...base, "birthDate"],
              message: "Una persona de 18 años o más debe registrarse como Adulto",
            });
          }
        }
        if (!companion.inheritEmergencyContact) {
          refineEmergency(ctx, companion, titularPhone, base);
        }
        if (hasBoardingPoints && !companion.inheritBoardingPoint && !companion.boardingPoint) {
          ctx.addIssue({
            code: "custom",
            path: [...base, "boardingPoint"],
            message: "Elige el punto de abordaje",
          });
        }
      });
    });
}

export type DirectEnrollmentFormInput = z.input<ReturnType<typeof buildDirectEnrollmentFormSchema>>;
export type DirectEnrollmentTitularFormInput = DirectEnrollmentFormInput["titular"];
export type DirectEnrollmentCompanionFormInput = DirectEnrollmentFormInput["companions"][number];

// ============================================================================
// Cuerpo de POST /bookings/:tourId/direct-enrollment (espejo de la API)
// ============================================================================
const enrollmentBoardingPointSchema = z.string().trim().min(1).optional();

const directEnrollmentTitularInputSchema = z.object({
  fullName: z.string().trim().min(3),
  whatsapp: z.string().trim().min(1),
  whatsappCountry: phoneCountrySchema,
  birthDate: z.iso.date(),
  boardingPoint: enrollmentBoardingPointSchema,
  email: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  emergencyContactCountry: phoneCountrySchema.optional(),
});

const directEnrollmentCompanionInputSchema = z.object({
  fullName: z.string().trim().min(3),
  passengerType: z.enum(PASSENGER_TYPES),
  birthDate: z.iso.date(),
  whatsapp: z.string().optional(),
  whatsappCountry: phoneCountrySchema.optional(),
  email: z.string().optional(),
  boardingPoint: enrollmentBoardingPointSchema,
  inheritTitularBoardingPoint: z.boolean().optional(),
  inheritTitularEmergencyContact: z.boolean().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  emergencyContactCountry: phoneCountrySchema.optional(),
});

export const directEnrollmentInputSchema = z.object({
  tourId: z.uuid(),
  titular: directEnrollmentTitularInputSchema,
  companions: z.array(directEnrollmentCompanionInputSchema).max(DIRECT_ENROLLMENT_MAX_COMPANIONS),
});

export const directEnrollmentOutputSchema = z.object({
  bookingId: z.uuid(),
  groupReference: z.string(),
  status: z.enum(["PENDING", "CONFIRMED"]),
  paymentStatus: z.string(),
  totalPassengers: z.number(),
  totalPrice: z.number(),
  requiredDeposit: z.number(),
  currency: z.enum(CURRENCIES),
  token: z.string(),
  availableSeats: z.number(),
  titular: z.object({
    travelerId: z.uuid(),
    fullName: z.string(),
    boardingPoint: z.string().nullable(),
  }),
  companions: z.array(
    z.object({
      travelerId: z.uuid(),
      fullName: z.string(),
      passengerType: z.enum(PASSENGER_TYPES),
      boardingPoint: z.string().nullable(),
    }),
  ),
});

export type DirectEnrollmentInput = z.input<typeof directEnrollmentInputSchema>;
export type DirectEnrollmentOutput = z.output<typeof directEnrollmentOutputSchema>;
