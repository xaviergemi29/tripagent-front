import { z } from "zod";
import { isTrivialPassword } from "@/shared/utils/password-strength.util";

export const PASSWORD_MIN_LENGTH = 8;
/** Límite de bcrypt: solo usa los primeros 72 bytes, así que se rechaza todo lo que lo supere. */
export const PASSWORD_MAX_LENGTH = 72;

const PASSWORD_MIN_MESSAGE = "La contraseña debe tener al menos 8 caracteres";
const PASSWORD_MAX_MESSAGE = "La contraseña no puede superar los 72 caracteres";
const TRIVIAL_PASSWORD_MESSAGE =
  "Elige una contraseña menos común: evita secuencias o palabras obvias.";

/**
 * Regla única de todo campo de contraseña (login, registro y cambio): recorte previo, 8–72
 * caracteres y 72 bytes UTF-8. Espejo de `passwordSchema` de la API.
 */
export const passwordSchema = z
  .string()
  .trim()
  .min(PASSWORD_MIN_LENGTH, PASSWORD_MIN_MESSAGE)
  .max(PASSWORD_MAX_LENGTH, PASSWORD_MAX_MESSAGE)
  // Si ya excede los 72 caracteres, `.max` lo reporta; así no se duplica el mensaje.
  .refine(
    (value) =>
      value.length > PASSWORD_MAX_LENGTH ||
      new TextEncoder().encode(value).length <= PASSWORD_MAX_LENGTH,
    {
      message: PASSWORD_MAX_MESSAGE,
    },
  );

/** Contraseña que se está eligiendo (registro y nueva contraseña): además, no trivial. */
export const newPasswordSchema = passwordSchema.refine((value) => !isTrivialPassword(value), {
  message: TRIVIAL_PASSWORD_MESSAGE,
});
