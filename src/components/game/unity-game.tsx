"use client";

import { useEffect, useRef, useState } from "react";
import { modes } from "@/data/modes";

/* ── Unity WebGL player (solo visual) ──────────────────────────
   Carga el build copiado en `public/unity/moonlander/Build/` con el
   loader oficial (`build.loader.js` → `createUnityInstance`).
   Sin puente de resultados todavía: el `APIManager` del compañero
   está sin llamar y el build ni lo incluye, así que esto solo
   muestra el juego y lo descarga con `Quit()` al salir. */

type UnityGameProps = {
  modeId: string;
  onClose: () => void;
};

type UnityInstance = {
  SetFullscreen: (mode: number) => void;
  Quit: () => Promise<void>;
};

declare global {
  interface Window {
    createUnityInstance?: (
      canvas: HTMLCanvasElement,
      config: Record<string, unknown>,
      onProgress?: (progress: number) => void,
    ) => Promise<UnityInstance>;
  }
}

const BASE = "/unity/moonlander/Build";

export function UnityGame({ modeId, onClose }: UnityGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instanceRef = useRef<UnityInstance | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mode = modes.find((m) => m.id === modeId);
  const title = mode?.title ?? modeId.toUpperCase();

  useEffect(() => {
    let cancelled = false;
    let script: HTMLScriptElement | null = null;

    const boot = async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Evita doble arranque en StrictMode: si el loader ya está en
        // el documento, reutilizarlo en vez de inyectarlo otra vez.
        const loaderUrl = `${BASE}/build.loader.js`;
        const existing = document.querySelector<HTMLScriptElement>(
          `script[src="${loaderUrl}"]`,
        );

        const loadScript = () =>
          new Promise<void>((resolve, reject) => {
            if (existing) {
              resolve();
              return;
            }
            script = document.createElement("script");
            script.src = loaderUrl;
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () =>
              reject(new Error("No se pudo cargar el loader de Unity."));
            document.body.appendChild(script);
          });

        await loadScript();
        if (cancelled) return;

        if (typeof window.createUnityInstance !== "function") {
          throw new Error("Unity no expuso createUnityInstance.");
        }

        const instance = await window.createUnityInstance(
          canvas,
          {
            arguments: [],
            dataUrl: `${BASE}/build.data`,
            frameworkUrl: `${BASE}/build.framework.js`,
            codeUrl: `${BASE}/build.wasm`,
            companyName: "DefaultCompany",
            productName: "MoonLander",
            productVersion: "1.0",
            showBanner: (msg: string, type: string) => {
              if (type === "error") setError(String(msg));
            },
          },
          (p) => {
            if (!cancelled) setProgress(p);
          },
        );

        if (cancelled) {
          await instance.Quit();
          return;
        }

        instanceRef.current = instance;
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "No se pudo iniciar Unity.",
          );
        }
      }
    };

    boot();

    return () => {
      cancelled = true;
      const instance = instanceRef.current;
      instanceRef.current = null;
      if (instance) {
        instance.Quit().catch(() => {});
      }
      // Solo se retira el script si lo creó esta instancia; si ya
      // existía (StrictMode / segundo modo) se deja para reutilizar.
      if (script) {
        script.remove();
        script = null;
      }
    };
  }, []);

  const fullscreen = () => {
    try {
      instanceRef.current?.SetFullscreen(1);
    } catch {
      // Unity ignora el fullscreen si el canvas no está listo.
    }
  };

  return (
    <section
      aria-label={`Lunar Lander — ${title}`}
      className="wire glow-ring px-5 py-5 sm:px-8 sm:py-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hud text-vector">
          {title} <span className="text-vector-dim">— WEBGL</span>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fullscreen}
            disabled={!ready}
            className="hud border border-vector-line px-4 py-2 text-vector transition-colors hover:border-neon hover:text-neon disabled:cursor-not-allowed disabled:opacity-40"
          >
            FULLSCREEN
          </button>
          <button
            type="button"
            onClick={onClose}
            className="hud border border-vector-line px-4 py-2 text-vector-dim transition-colors hover:border-neon hover:text-neon"
          >
            CLOSE
          </button>
        </div>
      </div>

      <div className="relative mt-4 overflow-hidden border border-vector-line bg-black">
        <canvas
          ref={canvasRef}
          id="unity-canvas"
          width={960}
          height={600}
          tabIndex={-1}
          className="block aspect-[16/10] h-auto w-full"
        />

        {!ready && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-void/85">
            <p className="hud blink text-vector">LOADING MODULE</p>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              className="h-2 w-56 overflow-hidden border border-vector-line"
            >
              <div
                className="h-full bg-neon transition-[width]"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="hud text-vector-dim">
              {Math.round(progress * 100)}%
            </p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-void/90 p-6 text-center">
            <p className="hud text-red-400">MODULE FAULT</p>
            <p className="hud max-w-[46ch] text-[0.8rem] leading-relaxed text-vector-dim">
              {error}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <p className="hud text-vector-mid">
          {error ? "BUILD FAULT" : ready ? "READY" : "LOADING"}
        </p>
        <p className="hud text-vector-dim">
          {ready
            ? "SCORE SYNC PENDING — SOLO VISUAL"
            : "BUILD LOCAL 1.0 — SIN COMPRESIÓN"}
        </p>
      </div>
    </section>
  );
}
