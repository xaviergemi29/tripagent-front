import { cn } from "@/lib/utils";
import {
  PASSWORD_STRENGTH_LABEL,
  getPasswordStrength,
  type PasswordStrengthLevel,
} from "@/shared/utils/password-strength.util";

const FILLED_BARS: Record<PasswordStrengthLevel, number> = { weak: 1, acceptable: 2, strong: 3 };
const BAR_COLOR: Record<PasswordStrengthLevel, string> = {
  weak: "bg-red-500",
  acceptable: "bg-amber-500",
  strong: "bg-emerald-500",
};
const TEXT_COLOR: Record<PasswordStrengthLevel, string> = {
  weak: "text-red-600",
  acceptable: "text-amber-600",
  strong: "text-emerald-600",
};

/** Indicador orientativo de fortaleza (3 segmentos) bajo un campo de contraseña nueva. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const hasValue = password.trim().length > 0;
  const level = getPasswordStrength(password);

  // La región en vivo existe siempre para que el lector de pantalla anuncie el primer valor.
  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      {hasValue && (
        <>
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {[1, 2, 3].map((bar) => (
              <span
                key={bar}
                className={cn(
                  "h-1 flex-1 rounded-full bg-slate-200",
                  bar <= FILLED_BARS[level] && BAR_COLOR[level],
                )}
              />
            ))}
          </div>
          <span className={cn("text-xs font-semibold", TEXT_COLOR[level])}>
            {PASSWORD_STRENGTH_LABEL[level]}
          </span>
        </>
      )}
    </div>
  );
}
