/**
 * La política de contraseña del alta, en un solo sitio.
 *
 * Aquí y no repartida entre el componente y la Action porque la necesitan
 * los dos y tienen que decir exactamente lo mismo: el `pattern` que el
 * navegador evalúa antes de enviar, la lista de requisitos que se enseña
 * bajo el campo y el aviso que el servidor devuelve cuando algo no cuadra.
 * Tres copias de "6+ y una mayúscula" es la forma más corta de que la
 * contraseña que el navegador acepta sea la que el servidor rechaza —o al
 * revés— y el síntoma de eso es un formulario que se envía y no pasa nada,
 * sin error en ninguna parte.
 *
 * El backend solo aplica el mínimo de Supabase (6 caracteres), así que
 * mayúscula, minúscula y número se validan aquí por el lado del frontend.
 * Con eso, el usuario las ve antes de gastar la llamada y no se queda
 * con un rechazo a medio camino.
 *
 * Sin dependencias de Node a propósito: lo importa un Client Component
 * (`signin-form.tsx`) y un módulo `"use server"` (`actions/auth.ts`).
 */

/** Caracteres mínimos. Es el mínimo real de Supabase; por debajo, nada pasa. */
export const PASSWORD_MIN_LENGTH = 6;

/** El límite común del formulario y de las acciones de servidor. */
export const PASSWORD_MAX_LENGTH = 200;

/**
 * Un requisito de la contraseña, con la clase de caracteres que exige.
 *
 * `fragment` es fuente de regex, no un `RegExp`, porque es lo que se
 * necesita para construir el `pattern` de HTML —que solo admite una
 * cadena— sin volver a escribir los requisitos como texto. De ahí sale
 * también el test, así que la regla que ve el usuario y la que se
 * evalúa no pueden ser dos cosas distintas.
 */
export interface PasswordRule {
  /** Identificador estable, para el `key` de la lista y para el test. */
  readonly id: string;
  /** Frase corta que se enseña bajo el campo, ya en minúsculas. */
  readonly requirement: string;
  /** Fuente de regex que debe encontrar algo en la contraseña entera. */
  readonly fragment: string;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: "length",
    requirement: `at least ${PASSWORD_MIN_LENGTH} characters`,
    fragment: `.{${PASSWORD_MIN_LENGTH},}`,
  },
  { id: "uppercase", requirement: "one uppercase letter", fragment: "[A-Z]" },
  { id: "lowercase", requirement: "one lowercase letter", fragment: "[a-z]" },
  { id: "number", requirement: "one number", fragment: "\\d" },
];

/** `id` de las reglas, en el orden en que se enseñan y se comprueban. */
export type PasswordRuleId = PasswordRule["id"];

/**
 * Si una contraseña cumple un requisito concreto.
 *
 * Va aquí y no dentro de `unmetPasswordRule` porque la lista de requisitos
 * del formulario necesita evaluarlos uno a uno —para ir marcando cada uno
 * conforme se cumplen— y esa evaluación tiene que ser la misma que usa la
 * Action, no una segunda copia escrita con la misma forma y distinto
 * resultado.
 */
export function satisfiesRule(rule: PasswordRule, value: string): boolean {
  return new RegExp(rule.fragment).test(value);
}

/**
 * El `pattern` de HTML, derivado de los requisitos de arriba.
 *
 * Cada regla aporta una mirada hacia adelante, `(?=...)`, precedida de `.*`
 * porque —y esto no es intuitivo— una mirada se evalúa siempre en la
 * posición en la que está, no "en cualquier punto de la cadena": encadenar
 * `(?=[A-Z])(?=[a-z])` exigiría que el *primer* carácter fuese a la vez
 * mayúscula y minúscula, y ninguna contraseña pasaría nunca. El `.*` de
 * delante es lo que convierte cada mirada en "algún sitio hay uno de
 * estos", y por eso el patrón y los tests por regla no pueden discrepar:
 * `(?=.*X)` sobre una cadena es exactamente lo mismo que `X` sin anclar.
 */
export const PASSWORD_PATTERN = `^${PASSWORD_RULES.map(
  (rule) => `(?=.*${rule.fragment})`,
).join("")}.*$`;

/** Los requisitos en una frase, para el tooltip nativo del navegador. */
export const PASSWORD_REQUIREMENTS = `Password needs ${PASSWORD_RULES.map(
  (rule) => rule.requirement,
).join(", ")}`;

/** Un requisito tal y como se lee bajo el campo: con la mayúscula puesta. */
export function passwordHint(rule: PasswordRule): string {
  return rule.requirement.charAt(0).toUpperCase() + rule.requirement.slice(1);
}

/** El requisito incumplido como frase suelta, o `null` si los cumple todos. */
export function unmetPasswordRule(value: string): PasswordRule | null {
  return PASSWORD_RULES.find((rule) => !satisfiesRule(rule, value)) ?? null;
}
