import z from "zod";
import { newPasswordSchema, passwordSchema } from "@/shared/schemas/password.schema";

export const changePasswordSchema = z
  .object({
    // Espejo de la API: la actual 8–72 (sin regla de triviales), la nueva además no trivial.
    currentPassword: passwordSchema,
    newPassword: newPasswordSchema,
    confirmPassword: z.string().trim().min(1, "Confirma la nueva contraseña"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "La nueva contraseña no puede ser igual a la actual",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
