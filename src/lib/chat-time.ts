/**
 * Las horas del chat, en un archivo solo.
 *
 * Antes vivían dentro de `chat.tsx`, que es donde las pintó el hilo y la
 * lista de conversaciones. El widget de la esquina pinta las suyas con
 * las MISMAS reglas —la hora si el mensaje es de hoy, el día si es de
 * otro— y tener dos formatos de hora en el mismo proyecto es tener dos
 * respuestas para «¿cuándo fue esto?». Así que lo que se mueve aquí es
 * solo eso: las dos formateadores y las dos reglas, sin tocar ninguna.
 *
 * ── POR QUÉ `Intl` Y NO `toLocaleTimeString` ─────────────────────
 * Porque el formateador se construye UNA vez y se reutiliza.
 * Construirlo por mensaje en un hilo de doscientos es trabajo tirado, y
 * aquí la columna de horas es exactamente el sitio donde se nota.
 */

import { DICTIONARIES, type Locale } from "./i18n";

/* Un formateador por idioma, construido la primera vez que se pide. */
const clocks = new Map<Locale, Intl.DateTimeFormat>();
const days = new Map<Locale, Intl.DateTimeFormat>();

function clockFor(locale: Locale): Intl.DateTimeFormat {
  let format = clocks.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
    clocks.set(locale, format);
  }
  return format;
}

function dayFor(locale: Locale): Intl.DateTimeFormat {
  let format = days.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, {
      day: "2-digit",
      month: "short",
    });
    days.set(locale, format);
  }
  return format;
}

/** Medianoche de hoy, en milisegundos. El origen de «¿es de hoy?». */
export function today(): number {
  return new Date().setHours(0, 0, 0, 0);
}

/** `hh:mm`. En la lista, el día en vez de la hora si ya no es de hoy. */
export function stamp(at: number, brief = false, locale: Locale = "es"): string {
  if (!at) return "";

  return at >= today() || !brief
    ? clockFor(locale).format(at)
    : dayFor(locale).format(at).toUpperCase();
}

/** La línea que separa un día de otro dentro del hilo. */
export function dayLine(at: number, locale: Locale = "es"): string {
  const start = new Date(at).setHours(0, 0, 0, 0);
  const diff = Math.round((today() - start) / 86_400_000);

  if (diff <= 0) return DICTIONARIES[locale]["chat.today"];
  if (diff === 1) return DICTIONARIES[locale]["chat.yesterday"];

  return dayFor(locale).format(at).toUpperCase();
}