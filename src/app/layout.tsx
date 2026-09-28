import type { Metadata, Viewport } from "next";
import { Rajdhani } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const vector = Rajdhani({
  weight: ["300", "400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-rajdhani",
});

export const metadata: Metadata = {
  title: "LUNAR LANDER — VECTOR EDITION",
  description:
    "Part of the Lunar Trails art project. A vector-arcade landing simulator: throttle down, set your descent angle, and touch down on flat ground.",
  keywords: ["lunar lander", "arcade", "vector game", "landing simulator"],
  openGraph: {
    title: "LUNAR LANDER — VECTOR EDITION",
    description:
      "Part of the Lunar Trails art project. A vector-arcade landing simulator.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${vector.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-void text-vector">
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
