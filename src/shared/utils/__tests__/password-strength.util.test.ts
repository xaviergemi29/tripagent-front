import { describe, expect, it } from "vitest";
import { getPasswordStrength, isTrivialPassword } from "../password-strength.util";

const TRIVIALS = [
  "12345678", "123456789", "1234567890", "87654321", "987654321", "0987654321", "11111111",
  "00000000", "99999999", "12341234", "12121212", "123123123", "password", "password1",
  "password12", "password123", "qwerty123", "qwertyui", "qwertyuiop", "admin123", "admin1234",
  "abc12345", "abcd1234", "iloveyou", "contrasena", "contrasena1", "contrasena123", "tripagent",
  "tripagent1", "tripagent123",
]; // prettier-ignore

describe("isTrivialPassword", () => {
  it("detecta todo el conjunto, sin importar mayúsculas, acentos ni espacios en los extremos", () => {
    for (const p of TRIVIALS) expect(isTrivialPassword(p)).toBe(true);
    expect(isTrivialPassword("  PASSWORD ")).toBe(true);
    expect(isTrivialPassword("Contraseña")).toBe(true);
  });

  it("detecta un solo carácter repetido y secuencias consecutivas completas de 8 o más", () => {
    for (const p of ["aaaaaaaa", "zzzzzzzzzz", "23456789", "abcdefgh", "hgfedcba", "98765432"])
      expect(isTrivialPassword(p)).toBe(true);
  });

  it("acepta frases y secuencias incompletas o cortas", () => {
    for (const p of [
      "mi perro come croquetas",
      "Viaje a Zacatlán",
      "abcdefg1",
      "1234567",
      "13579246",
    ])
      expect(isTrivialPassword(p)).toBe(false);
  });
});

describe("getPasswordStrength", () => {
  it("vacía, corta, trivial o de un solo tipo con menos de 10 → débil", () => {
    for (const p of ["", "   ", "abc12", "12345678", "zacatlan", "zacatlanx"])
      expect(getPasswordStrength(p)).toBe("weak");
  });

  it("aceptable con variedad o longitud intermedia", () => {
    expect(getPasswordStrength("secreta123")).toBe("acceptable");
    expect(getPasswordStrength("zacatlanxx")).toBe("acceptable");
  });

  it("fuerte con 12+ caracteres o 10+ con tres tipos", () => {
    expect(getPasswordStrength("mi viaje a oaxaca")).toBe("strong");
    expect(getPasswordStrength("zacatlanxxxx")).toBe("strong");
    expect(getPasswordStrength("Zacatlan26")).toBe("strong");
  });

  it("se evalúa sobre el valor recortado", () => {
    expect(getPasswordStrength("  abc  ")).toBe("weak");
  });
});
