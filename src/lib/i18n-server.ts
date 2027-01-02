import { cookies, headers } from "next/headers";
import {
  DICTIONARIES,
  resolveInitialLocale,
  type DictKey,
  type Locale,
} from "./i18n";

/** Locale del request en un Server Component (cookie o Accept-Language). */
export async function serverLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return resolveInitialLocale(
    cookieStore.get("ll-locale")?.value,
    headerStore.get("accept-language"),
  );
}

/** Traductor para Server Components (mismas claves que el cliente). */
export function serverT(locale: Locale) {
  return (key: DictKey, vars?: Record<string, string | number>) => {
    let text = DICTIONARIES[locale][key] ?? DICTIONARIES.es[key] ?? key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  };
}
