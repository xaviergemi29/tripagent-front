import { describe, expect, it } from "vitest";
import { registerAgencyFormSchema } from "../register-agency.schema";
import { loginSchema } from "../login.schema";
import { changePasswordSchema } from "../security.schema";
import { userProfileSchema } from "../session.schema";

const pathsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => i.path.join("."));

const TRIVIALS = [
  "12345678", "123456789", "1234567890", "87654321", "987654321", "0987654321", "11111111",
  "00000000", "99999999", "12341234", "12121212", "123123123", "password", "password1",
  "password12", "password123", "qwerty123", "qwertyui", "qwertyuiop", "admin123", "admin1234",
  "abc12345", "abcd1234", "iloveyou", "contrasena", "contrasena1", "contrasena123", "tripagent",
  "tripagent1", "tripagent123",
]; // prettier-ignore

/** Casos comunes a los tres flujos (misma regla que la API). */
function expectPasswordLimits(errorsFor: (password: string) => string[], field: string) {
  it("rechaza menos de 8, más de 72 caracteres y más de 72 bytes", () => {
    expect(errorsFor("corta12")).toContain(field);
    expect(errorsFor("a".repeat(73))).toContain(field);
    expect(errorsFor("ñ".repeat(37))).toContain(field); // 37 caracteres, 74 bytes
    expect(errorsFor("   ")).toContain(field);
    expect(errorsFor("ñá".repeat(18))).not.toContain(field);
  });
}

describe("loginSchema", () => {
  it("acepta correo y contraseña de 8+ caracteres", () => {
    expect(loginSchema.parse({ email: "ana@agencia.mx", password: "secreta12" })).toEqual({
      email: "ana@agencia.mx",
      password: "secreta12",
    });
  });

  it("recorta correo y contraseña, y pasa el correo a minúsculas ANTES de validar", () => {
    expect(loginSchema.parse({ email: " Ana@Agencia.MX ", password: "  secreta12 " })).toEqual({
      email: "ana@agencia.mx",
      password: "secreta12",
    });
  });

  it("rechaza correo inválido", () => {
    expect(pathsOf(loginSchema.safeParse({ email: "ana", password: "secreta12" }))).toEqual([
      "email",
    ]);
  });

  it("no aplica la lista de triviales (solo se elige al registrar)", () => {
    expect(loginSchema.safeParse({ email: "ana@agencia.mx", password: "12345678" }).success).toBe(
      true,
    );
  });

  expectPasswordLimits(
    (password) => pathsOf(loginSchema.safeParse({ email: "ana@agencia.mx", password })),
    "password",
  );

  it("el mensaje del mínimo y del máximo es el del contrato", () => {
    const messages = (password: string) => {
      const r = loginSchema.safeParse({ email: "ana@agencia.mx", password });
      return r.success ? [] : r.error.issues.map((i) => i.message);
    };
    expect(messages("corta")).toEqual(["La contraseña debe tener al menos 8 caracteres"]);
    expect(messages("a".repeat(73))).toEqual(["La contraseña no puede superar los 72 caracteres"]);
    expect(messages("ñ".repeat(37))).toEqual(["La contraseña no puede superar los 72 caracteres"]);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "anterior1",
    newPassword: "nueva123",
    confirmPassword: "nueva123",
  };
  const newErrors = (newPassword: string) =>
    pathsOf(
      changePasswordSchema.safeParse({ ...valid, newPassword, confirmPassword: newPassword }),
    );

  it("acepta un cambio válido y entrega los valores recortados", () => {
    expect(changePasswordSchema.parse({ ...valid, newPassword: " nueva123 " })).toEqual(valid);
  });

  it("la confirmación debe coincidir (comparando valores recortados)", () => {
    expect(
      pathsOf(changePasswordSchema.safeParse({ ...valid, confirmPassword: "otra1234" })),
    ).toEqual(["confirmPassword"]);
    expect(
      changePasswordSchema.safeParse({ ...valid, confirmPassword: " nueva123 " }).success,
    ).toBe(true);
  });

  it("la nueva debe ser distinta de la actual (valores recortados)", () => {
    const same = { currentPassword: " nueva123", newPassword: "nueva123 ", confirmPassword: "x" };
    expect(
      pathsOf(changePasswordSchema.safeParse({ ...same, confirmPassword: "nueva123" })),
    ).toEqual(["newPassword"]);
  });

  it("la actual y la nueva exigen 8–72 (la actual sin regla de triviales)", () => {
    expect(
      pathsOf(
        changePasswordSchema.safeParse({
          currentPassword: "abc123",
          newPassword: "nueva123",
          confirmPassword: "nueva123",
        }),
      ),
    ).toEqual(["currentPassword"]);
    expect(changePasswordSchema.safeParse({ ...valid, currentPassword: "12345678" }).success).toBe(
      true,
    );
    expect(
      pathsOf(
        changePasswordSchema.safeParse({
          currentPassword: "",
          newPassword: "2",
          confirmPassword: "",
        }),
      ),
    ).toEqual(expect.arrayContaining(["currentPassword", "newPassword", "confirmPassword"]));
  });

  expectPasswordLimits(newErrors, "newPassword");

  it("rechaza triviales y acepta frases con o sin espacios en los extremos", () => {
    for (const p of [...TRIVIALS, "aaaaaaaa", "23456789", "abcdefgh"])
      expect(newErrors(p)).toContain("newPassword");
    expect(newErrors("  mi viaje a oaxaca ")).toEqual([]);
    expect(newErrors("Viaje a Zacatlán")).toEqual([]);
  });
});

describe("registerAgencyFormSchema (contraseña)", () => {
  const base = {
    fullName: "Carlos Mendoza",
    agencyName: "Viajes MX",
    whatsapp: "2281234567",
    whatsappCountry: "MX",
    email: "carlos@agencia.mx",
  };
  const pwErrors = (password: string) =>
    pathsOf(registerAgencyFormSchema.safeParse({ ...base, password }));

  expectPasswordLimits(pwErrors, "password");

  it("rechaza triviales y acepta frases recortadas", () => {
    for (const p of [...TRIVIALS, "bbbbbbbb", "87654321", "hgfedcba"])
      expect(pwErrors(p)).toContain("password");
    expect(pwErrors("secreta123")).toEqual([]);
    expect(
      registerAgencyFormSchema.parse({ ...base, password: " mi perro come croquetas " }).password,
    ).toBe("mi perro come croquetas");
  });
});

describe("userProfileSchema (GET /auth/me)", () => {
  const profile = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "ana@agencia.mx",
    fullName: "Ana Torres",
    role: "ADMIN",
    agencyId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    agencyName: "Viajes Xalapa",
  };

  it("el logotipo es opcional y puede ser null", () => {
    expect(userProfileSchema.safeParse(profile).success).toBe(true);
    expect(userProfileSchema.safeParse({ ...profile, agencyLogoPath: null }).success).toBe(true);
    expect(
      userProfileSchema.safeParse({ ...profile, agencyLogoPath: "/uploads/logos/a.png" }).success,
    ).toBe(true);
  });

  it("rechaza una respuesta sin agencia", () => {
    const { agencyId, ...withoutAgency } = profile;
    void agencyId;
    expect(pathsOf(userProfileSchema.safeParse(withoutAgency))).toContain("agencyId");
  });
});
