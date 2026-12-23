import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Sin compresión del servidor: el wasm de Unity (25 MB) se sirve
     gzip+chunked sin Content-Length y UnityCache lo avisa por
     consola en cada carga. El wasm ya es binario denso —recomprimirlo
     no ahorra nada útil— y en Vercel el edge sigue comprimiendo el
     resto de respuestas. */
  compress: false,
  async headers() {
    /* `Content-Encoding: identity` siempre: sin él, el servidor
       comprime el wasm al vuelo y lo sirve chunked sin
       Content-Length, y UnityCache avisa por consola en cada carga
       ("Response is served without Content-Length header") además
       de no poder cachear en progreso. Con la identidad declarada
       no se recomprime (el wasm ya es binario denso: no gana nada)
       y la longitud llega explícita. */
    const identity = [
      {
        source: "/unity/moonlander/Build/:path*",
        headers: [{ key: "Content-Encoding", value: "identity" }],
      },
    ];

    /* `immutable` SOLO en producción: en `next dev` los artefactos
       de Unity cambian en disco con cada build mientras la URL
       (incluso con `?v=`) puede seguir siendo la misma, y una
       caché inmutable en desarrollo deja al navegador con archivos
       viejos o a medias (capturados mientras `cp` sobrescribía) →
       mezcla wasm/data que acaba en errores cíclicos del runtime.
       En dev se sirve con revalidación para que siempre coja lo
       último; en Vercel (producción) sí conviene el año de caché. */
    if (process.env.NODE_ENV !== "production") return identity;

    return [
      ...identity,
      {
        source: "/unity/moonlander/Build/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
