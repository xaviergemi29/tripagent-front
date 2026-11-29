/**
 * @description Convierte una fecha a `Date` sin correr el día. Una fecha sin hora ("YYYY-MM-DD", como
 * la salida de un tour o la fecha de nacimiento) se toma a medianoche **local**: `new Date("1990-05-29")`
 * la toma en UTC, que en CDMX es el 28 a las 18:00, y la mostraba un día antes. Una fecha con hora se
 * interpreta tal cual.
 * @example parseDateOnly("1990-05-29").getDate() // 29 en cualquier zona horaria
 */
export const parseDateOnly = (dateString: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) return new Date(dateString);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

/**
 * @description Formatea una fecha u objeto Date a YYYY-MM-DD para compatibilidad estricta con <input type="date" />.
 * @param {string | Date | undefined | null} dateInput - Fecha en formato ISO o instancia Date.
 * @returns {string} Fecha en formato "YYYY-MM-DD". Devuelve string vacío si es inválido.
 * @example
 * formatForDateInput(new Date("2026-10-23T15:00:00.000Z")) // "2026-10-23"
 * formatForDateInput("2026-10-23T15:00:00Z") // "2026-10-23"
 */
export const formatForDateInput = (dateInput: string | Date | undefined | null): string => {
  if (!dateInput) return "";

  if (typeof dateInput === "string") {
    if (dateInput.length >= 10 && !isNaN(Date.parse(dateInput))) {
      return dateInput.slice(0, 10);
    }
  }

  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

/**
 * @description Parsea una fecha "YYYY-MM-DD" y la formatea a un string corto en español de México.
 * El split manual evita que el motor JS aplique el offset de la zona horaria local y desvíe el día.
 * @param {string} departureDateTime - Fecha en formato "YYYY-MM-DD".
 * @returns {string} Fecha formateada corta.
 * @example
 * formatLocalDate("2026-09-21") // "sáb., 21 sept." (dependiendo del navegador)
 * formatLocalDate("2026-09-21", { withYear: true }) // "Sáb, 21 de sept de 2026"
 */
export const formatLocalDate = (
  departureDateTime: string,
  options: { withYear?: boolean } = {},
): string => {
  if (!departureDateTime) return "";
  const [year, month, day] = departureDateTime.split("-").map(Number);
  if (!year || !month || !day) return departureDateTime;

  const localDate = new Date(year, month - 1, day);

  const formatted = new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    ...(options.withYear ? { year: "numeric" as const } : {}),
  }).format(localDate);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

/**
 * @description Parsea una fecha "YYYY-MM-DD" y la formatea a un string largo en español con mayúscula inicial.
 * @param {string | null | undefined} dateString - Fecha en formato "YYYY-MM-DD".
 * @returns {string} Fecha formateada larga.
 * @example
 * formatSpanishLongDate("2026-10-23") // "Viernes, 23 de octubre"
 */
export const formatSpanishLongDate = (dateString?: string | null): string => {
  if (!dateString) return "";
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return dateString;

  const date = new Date(year, month - 1, day);

  const formatter = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const formatted = formatter.format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

/**
 * @description Única función de presentación de horas del front: formato de 12 horas sin cero a la
 * izquierda, minutos siempre y AM/PM en mayúsculas ("6:00 PM", "8:05 AM", "12:30 PM"). Recibe la
 * hora tal como la guardan los formularios (`<input type="time">`, "HH:mm" de 24 h); también acepta
 * solo la hora ("9") o una hora que ya trae AM/PM ("7:00 am"). Los valores de los formularios y
 * del contrato siguen en "HH:mm": esto solo cambia lo que se muestra.
 * @returns Hora formateada; "--:--" si está vacía o no es una hora válida.
 * @example
 * formatPickupTime("18:00") // "6:00 PM"
 * formatPickupTime("00:00") // "12:00 AM"
 * formatPickupTime("08:05") // "8:05 AM"
 */
export const formatPickupTime = (timeStr?: string | null): string => {
  const match = timeStr?.trim().match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?\s*m?\.?$/i);
  if (!match) return "--:--";

  const [, hoursStr, minutesStr = "00", meridiem] = match;
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  const isValid = meridiem ? hours >= 1 && hours <= 12 : hours <= 23;
  if (!isValid || minutes > 59) return "--:--";

  const isPM = meridiem ? meridiem.toLowerCase() === "p" : hours >= 12;
  return `${hours % 12 || 12}:${minutesStr} ${isPM ? "PM" : "AM"}`;
};

/**
 * @description Hora de un instante (timestamp ISO o `Date`) con `formatPickupTime`. Con `timeZone`
 * se lee en esa zona (p. ej. "America/Mexico_City"); sin ella, en la del navegador.
 * @returns "6:00 PM", o "" si la fecha no es válida.
 */
export const formatInstantTime = (value: string | Date, timeZone?: string): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  return formatPickupTime(`${hour}:${minute}`);
};

/**
 * @description Combina el formateador de fecha larga y hora de abordaje para generar el string completo del Tour.
 * @param {string} dateString - Fecha en formato "YYYY-MM-DD".
 * @param {Array<{ time?: string }>} [boardingPoints] - Arreglo de puntos de abordaje de la base de datos.
 * @returns {string} String compuesto.
 * @example
 * formatTourDateTime("2026-10-23", [{ time: "15:30" }]) // "Viernes, 23 de octubre • 3:30 PM"
 */
/**
 * @description Hora de abordaje más temprana ("HH:mm", 24 h) entre los puntos del tour, sin
 * reordenar el arreglo original. Es la hora de salida que muestran el listado de `/tours` y el
 * folleto público (hasta el 2026-11-16 el listado tomaba la del primer punto capturado).
 * @example getEarliestBoardingTime([{ time: "07:00" }, { time: "06:00" }]) // "06:00"
 */
export const getEarliestBoardingTime = (
  boardingPoints?: ReadonlyArray<{ time?: string | null }> | null,
): string | null => {
  const times = (boardingPoints ?? [])
    .map((point) => point.time?.trim())
    .filter((time): time is string => Boolean(time));
  if (times.length === 0) return null;
  return times.reduce((earliest, time) => (time.localeCompare(earliest) < 0 ? time : earliest));
};

export const formatTourDateTime = (
  dateString?: string | null,
  boardingPoints?: ReadonlyArray<{ time?: string | null }> | null,
): string => {
  if (!dateString) return "";
  const baseDate = formatSpanishLongDate(dateString);

  const earliestTime = getEarliestBoardingTime(boardingPoints);
  if (earliestTime) return `${baseDate} • ${formatPickupTime(earliestTime)}`;

  return baseDate;
};

/**
 * @description Fecha y hora corta de un timestamp, para historiales y movimientos
 * ("mié 25 de nov, 6:05 PM"), en la zona del navegador. La hora sale de `formatInstantTime`.
 * @returns La fecha y hora formateada, o "" si la entrada es nula o no es válida.
 */
export const formatShortDateTime = (dateString: string): string => {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  return `${day}, ${formatInstantTime(date)}`;
};

/**
 * @description Fecha y hora de un instante ISO en la zona de referencia del producto
 * (`America/Mexico_City`), sin depender de la zona del navegador o del servidor.
 * @example formatMexicoDateTime("2026-11-25T18:30:00.000Z") // "25 de noviembre de 2026, 12:30 PM"
 */
export const formatMexicoDateTime = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const day = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return `${day}, ${formatInstantTime(date, "America/Mexico_City")}`;
};

/**
 * @description Devuelve la fecha de hoy (zona horaria local) en formato "YYYY-MM-DD".
 * Útil para establecer valores por defecto en `<input type="date">` o prefijos de nombres de archivos.
 *
 * @returns {string} Fecha actual en formato "YYYY-MM-DD".
 */
export const getTodayIsoString = (): string => {
  // Fecha local, no UTC: con `toISOString()` daba la de mañana desde las 18:00 en CDMX.
  return formatForDateInput(new Date());
};

/**
 * @description Procesa una fecha de nacimiento y devuelve un objeto compuesto con datos clave
 * para validaciones de negocio (UI de reservas, validación de menores de edad, etc.).
 *
 * @param {string | null | undefined} birthdateStr - Fecha de nacimiento ingresada.
 * @returns {Object | null} Objeto con la fecha formateada, edad calculada y flag de minoría de edad, o null si es inválida.
 */
export function formatBirthdateAndAge(birthdateStr?: string | null): {
  formattedDate: string;
  age: number | null;
  isMinor: boolean;
} | null {
  if (!birthdateStr) return null;
  const birthDate = parseDateOnly(birthdateStr);
  if (isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();

  // Ajuste de edad si el mes actual es anterior al de nacimiento o si estamos en el mes pero no ha llegado el día
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  const formattedDate = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(birthDate);

  return {
    formattedDate,
    age: age >= 0 ? age : null,
    isMinor: age < 18,
  };
}

/**
 * Hoy en la hora de CDMX (`YYYY-MM-DD`), zona de referencia del producto (espejo de
 * `getTodayInMexico` de la API). Sirve de `max`/`min` en los `<input type="date">` y para comparar
 * fechas sin hora como texto.
 */
export const getTodayInMexico = (now: Date = new Date()): string =>
  now.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

/** Mensajes compartidos por los formularios (mismos textos que la API). */
export const BIRTH_DATE_REQUIRED_ERROR = "La fecha de nacimiento es obligatoria";
export const FUTURE_BIRTH_DATE_ERROR = "La fecha de nacimiento no puede ser futura";
export const PAST_DEPARTURE_ERROR = "La fecha de salida no puede ser anterior a hoy";

/** Edad mínima de un adulto: debajo de ella se sugiere registrar como Niño (y al revés). */
export const ADULT_AGE = 18;

/**
 * ¿Quien nació en `birthDate` (`YYYY-MM-DD`) ya cumplió `years` años hoy en CDMX? Espejo de
 * `hasReachedAge` de la API: compara como texto el cumpleaños número `years` con hoy.
 */
export const hasReachedAge = (birthDate: string, years: number, now: Date = new Date()): boolean =>
  `${Number(birthDate.slice(0, 4)) + years}${birthDate.slice(4)}` <= getTodayInMexico(now);

/** Un menor de 18 años nunca es titular de una reserva (mismo texto que la API, 2026-11-23). */
export const MINOR_HOLDER_ERROR =
  "El titular de la reserva debe ser mayor de edad (18 años o más). Registra a un adulto como titular y al menor como acompañante.";

/**
 * Aviso (no bloquea) cuando la fecha de nacimiento no coincide con el tipo de pasajero: un
 * "Adulto" menor de 18 años o un "Niño" de 18 o más. `null` si coinciden o falta la fecha.
 */
export function getPassengerTypeAgeHint(
  passengerType: "ADULT" | "CHILD" | undefined,
  birthDate: string | null | undefined,
): string | null {
  const age = formatBirthdateAndAge(birthDate)?.age;
  if (age === null || age === undefined || !passengerType) return null;
  if (passengerType === "ADULT" && age < ADULT_AGE) {
    return `Por su fecha de nacimiento tiene ${age} años: ¿debería registrarse como Niño (menor)?`;
  }
  if (passengerType === "CHILD" && age >= ADULT_AGE) {
    return `Por su fecha de nacimiento tiene ${age} años: ¿debería registrarse como Adulto?`;
  }
  return null;
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Tiempo transcurrido desde un instante ISO, en español de México (notificaciones in-app,
 * 2026-11-22): "Justo ahora", "Hace 5 min", "Hace 3 h", "Ayer", "Hace 4 días", "Hace 1 semana",
 * "Hace 3 semanas". Es una diferencia de duración (no de días calendario), así que no depende de
 * la zona horaria. Un instante futuro (reloj adelantado del servidor) cuenta como "Justo ahora".
 */
export function formatRelativeTime(isoDate: string, now: Date = new Date()): string {
  const elapsed = now.getTime() - new Date(isoDate).getTime();
  if (!Number.isFinite(elapsed) || elapsed < MINUTE_MS) return "Justo ahora";
  if (elapsed < HOUR_MS) return `Hace ${Math.floor(elapsed / MINUTE_MS)} min`;
  if (elapsed < DAY_MS) return `Hace ${Math.floor(elapsed / HOUR_MS)} h`;

  const days = Math.floor(elapsed / DAY_MS);
  if (days === 1) return "Ayer";
  if (days < 7) return `Hace ${days} días`;

  const weeks = Math.floor(days / 7);
  return weeks === 1 ? "Hace 1 semana" : `Hace ${weeks} semanas`;
}
