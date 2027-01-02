import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Artefactos de Unity: JS generado/minificado por emscripten (el
    // proyecto entero de `game/` y el build copiado a `public/`).
    // No es código de este repo y lintearlo solo produce ruido
    // (no-this-alias, rules-of-hooks sobre el glue de WebGL, …).
    "game/**",
    "public/unity/**",
  ]),
]);

export default eslintConfig;
