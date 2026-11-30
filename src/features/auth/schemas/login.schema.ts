import { z } from "zod";
import { passwordSchema } from "@/shared/schemas/password.schema";

export const loginSchema = z.object({
  // trim/minúsculas ANTES de validar (z.email().trim() valida primero y rechaza " a@b.mx").
  email: z.string().trim().toLowerCase().pipe(z.email("Ingresa un correo válido")),
  // Recortada como en la API; sin regla de contraseñas triviales (solo se elige al registrar).
  password: passwordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
