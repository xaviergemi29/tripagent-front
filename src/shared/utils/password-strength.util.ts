export type PasswordStrengthLevel = "weak" | "acceptable" | "strong";

export const PASSWORD_STRENGTH_LABEL: Record<PasswordStrengthLevel, string> = {
  weak: "Débil",
  acceptable: "Aceptable",
  strong: "Fuerte",
};

/** Contraseñas obvias (comparación en minúsculas y sin acentos). Espejo de la API. */
const TRIVIAL_PASSWORDS: ReadonlySet<string> = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "987654321",
  "0987654321",
  "11111111",
  "00000000",
  "99999999",
  "12341234",
  "12121212",
  "123123123",
  "password",
  "password1",
  "password12",
  "password123",
  "qwerty123",
  "qwertyui",
  "qwertyuiop",
  "admin123",
  "admin1234",
  "abc12345",
  "abcd1234",
  "iloveyou",
  "contrasena",
  "contrasena1",
  "contrasena123",
  "tripagent",
  "tripagent1",
  "tripagent123",
]);

const MIN_SEQUENCE_LENGTH = 8;

/** Dígitos o letras estrictamente consecutivos (ascendente o descendente) de principio a fin. */
function isConsecutiveRun(value: string): boolean {
  if (value.length < MIN_SEQUENCE_LENGTH) return false;
  if (!/^(\d+|[a-z]+)$/.test(value)) return false;
  const step = value.charCodeAt(1) - value.charCodeAt(0);
  if (Math.abs(step) !== 1) return false;
  for (let i = 1; i < value.length; i += 1) {
    if (value.charCodeAt(i) - value.charCodeAt(i - 1) !== step) return false;
  }
  return true;
}

/**
 * Contraseña obvia: lista corta, un solo carácter repetido o una secuencia consecutiva completa.
 * Se evalúa sobre el valor recortado. Espejo de `isTrivialPassword` de la API.
 */
export function isTrivialPassword(password: string): boolean {
  const normalized = password.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return (
    TRIVIAL_PASSWORDS.has(normalized) ||
    (normalized.length > 0 && new Set(normalized).size === 1) ||
    isConsecutiveRun(normalized)
  );
}

/**
 * Indicador orientativo (no bloquea el envío; lo hace el schema). Se evalúa sobre el valor
 * recortado y tipos de carácter: minúscula, mayúscula, dígito y símbolo o espacio.
 */
export function getPasswordStrength(password: string): PasswordStrengthLevel {
  const value = password.trim();
  if (value.length < 8 || isTrivialPassword(value)) return "weak";

  const types = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((re) => re.test(value)).length;
  if (types <= 1 && value.length < 10) return "weak";
  if (value.length >= 12 || (value.length >= 10 && types >= 3)) return "strong";
  return "acceptable";
}
