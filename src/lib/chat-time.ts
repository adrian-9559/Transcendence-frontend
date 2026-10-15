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

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

const day = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
});

/** Medianoche de hoy, en milisegundos. El origen de «¿es de hoy?». */
export function today(): number {
  return new Date().setHours(0, 0, 0, 0);
}

/** `hh:mm`. En la lista, el día en vez de la hora si ya no es de hoy. */
export function stamp(at: number, brief = false): string {
  if (!at) return "";

  return at >= today() || !brief
    ? clock.format(at)
    : day.format(at).toUpperCase();
}

/** La línea que separa un día de otro dentro del hilo. */
export function dayLine(at: number): string {
  const start = new Date(at).setHours(0, 0, 0, 0);
  const diff = Math.round((today() - start) / 86_400_000);

  if (diff <= 0) return "HOY";
  if (diff === 1) return "AYER";

  return day.format(at).toUpperCase();
}