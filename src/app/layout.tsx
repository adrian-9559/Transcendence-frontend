import type { Metadata, Viewport } from "next";
import { Rajdhani, Silkscreen, Press_Start_2P } from "next/font/google";
import { cookies, headers } from "next/headers";
import Script from "next/script";
import { getSession } from "@/lib/dal";
import { AuthProvider } from "@/components/auth/auth-provider";
import { SettingsProvider } from "@/components/settings/settings-provider";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { DICTIONARIES, resolveInitialLocale } from "@/lib/i18n";
import { serverLocale, serverT } from "@/lib/i18n-server";
import { ChatWidget } from "@/components/layout/chat-widget";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { Starfield } from "@/components/layout/starfield";
import { Analytics } from "@vercel/analytics/next";
import { settingsScript } from "@/lib/settings";
import "./globals.css";

const vector = Rajdhani({
  weight: ["300", "400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-rajdhani",
});

/* La voz píxel del arcade: etiquetas, botones y lecturas del HUD.
   Grueso y legible en pequeño —el VT323 anterior era tan fino que de
   lejos fundía en letra normal—. Dos pesos para jerarquía. */
const pixel = Silkscreen({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-silkscreen",
});

/* Pixel con caja real (mayúsculas y minúsculas): para lo que se
   escribe y se lee tal cual (campos, nombres, chat). Press Start 2P
   tiene glifos minúsculos de verdad, a diferencia de Silkscreen. */
const pixelCase = Press_Start_2P({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-press-start-2p",
});



export async function generateMetadata(): Promise<Metadata> {
  const t = serverT(await serverLocale());
  return {
    title: "LUNAR LANDER — VECTOR EDITION",
    description: t("meta.site.description"),
    keywords: ["lunar lander", "arcade", "vector game", "landing simulator"],
    openGraph: {
      title: "LUNAR LANDER — VECTOR EDITION",
      description: t("meta.site.ogDescription"),
      type: "website",
    },
  };
}

/* Safari del iPhone acerca la pantalla al tocar un campo cuya letra
   mide menos de 16 px, y la letra pixel de los campos mide 13. Con
   `maximum-scale=1` deja de hacerlo, y en iOS se puede seguir ampliando
   con dos dedos (Safari ignora ese tope para el pellizco). Solo se manda
   a iOS: en Android el mismo tope sí bloquearía el pellizco, y allí el
   navegador no acerca la pantalla al escribir. Tiene que ir en el HTML
   del servidor: añadido después desde el cliente, Safari no lo aplica. */
export async function generateViewport(): Promise<Viewport> {
  const userAgent = (await headers()).get("user-agent") ?? "";
  const isIOS = /iPhone|iPad|iPod/.test(userAgent);

  return {
    themeColor: "#000000",
    colorScheme: "dark",
    ...(isIOS ? { maximumScale: 1 } : {}),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // El tema del piloto autenticado se conoce en el servidor a partir de la
  // cookie de sesión, así que se pinta ya en el primer HTML y no hay que
  // esperar al fetch del cliente para que el color deje de ser el azul por
  // defecto.
  const session = await getSession();
  const theme = session?.user?.theme ?? null;
  const locale = resolveInitialLocale(
    (await cookies()).get("ll-locale")?.value,
    (await headers()).get("accept-language"),
  );

  return (
    // `data-theme` / `data-motion` los fija el script de abajo antes de hidratar,
    // así que el servidor no puede conocerlos: se silencia el aviso de
    // desajuste de atributos en <html>.
    <html
      lang={locale}
      data-scroll-behavior="smooth"
      data-theme={theme ?? undefined}
      className={`${vector.variable} ${pixel.variable} ${pixelCase.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <Script
          id="ll-settings"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: settingsScript }}
        />
      </head>
      <body className="flex min-h-full flex-col bg-void text-vector">
        {/* El cristal de la recreativa, lo primero que se pinta y lo
            último que se ve: cubre cabecera y contenido con las
            scanlines. No toca el puntero, así que todo sigue clicándose
            a su través. */}
        <Starfield />
        <div aria-hidden="true" className="crt-glass" />
        <a
          href="#main-content"
          className="skip-link"
        >
          {DICTIONARIES[locale]["skip.main"]}
        </a>
        {/* El orden es el inverso al que se lee: los ajustes necesitan
            saber quién es para ir a preguntar al backend qué tiene
            guardado ese piloto, y la autenticación no necesita ningún
            ajuste para decir si hay sesión. */}
        <LanguageProvider initialLocale={locale}>
        <AuthProvider>
          <SettingsProvider>
            <SiteHeader />
            <div className="relative z-10 flex flex-1 flex-col">
              {children}
            </div>
            <SiteFooter />
            {/* El círculo va DENTRO del provider de ajustes y no fuera
                por cambiar una cosa: se lee como que solo necesita la
                sesión, pero sus filas pintan avatares y un `PilotMark`
                es un `Watcher`, que lee la forma de ojo y su color del
                store de ajustes. Fuera de aquí, abrir el panel era un
                «useSettings debe usarse dentro de <SettingsProvider>». */}
            <ChatWidget />
          </SettingsProvider>
        </AuthProvider>
        </LanguageProvider>
        {/* Vercel Web Analytics (plan gratuito/Hobby): sin cookies ni
            datos personales; cuenta visitas y páginas en agregado. Solo
            recoge datos con el proyecto desplegado en Vercel y con
            «Web Analytics» activado en su panel; en local no envía nada. */}
        <Analytics />
      </body>
    </html>
  );
}
