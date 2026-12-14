import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    /* `immutable` SOLO en producción: en `next dev` los artefactos
       de Unity cambian en disco con cada build mientras la URL
       (incluso con `?v=`) puede seguir siendo la misma, y una
       caché inmutable en desarrollo deja al navegador con archivos
       viejos o a medias (capturados mientras `cp` sobrescribía) →
       mezcla wasm/data que acaba en errores cíclicos del runtime.
       En dev se sirve con revalidación para que siempre coja lo
       último; en Vercel (producción) sí conviene el año de caché. */
    if (process.env.NODE_ENV !== "production") return [];

    return [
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
