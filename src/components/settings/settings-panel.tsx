"use client";

import { themes } from "@/data/themes";
import { useSettings, type SettingsSync } from "@/components/settings/settings-provider";
import { useAuth } from "@/components/auth/auth-provider";
import { DeleteAccountButton } from "@/components/settings/delete-account-button";
import { ControlsPanel } from "@/components/game/controls-panel";
import { useGameControls } from "@/lib/game-controls";
import { useLanguage } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-vector-line">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-vector-line px-4 py-3">
        <h2 className="hud glow-text">{title}</h2>
        <p className="hud text-vector-mid">{hint}</p>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function ThemeSwatches() {
  const { t } = useLanguage();
  const { theme, setTheme } = useSettings();

  return (
    <div
      role="radiogroup"
      aria-label={t("settings.themeColorAria")}
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {themes.map((item) => {
        const selected = item.id === theme;

        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-state={selected ? "selected" : undefined}
            onClick={() => setTheme(item.id)}
            /* el color de la tarjeta, para que el hover y la selección
               se pinten con el suyo y no con el del tema que esté
               puesto. Y como ese tono es también el del círculo de
               muestra, el relleno de la elegida tiene que ser un velo
               y no el color entero, o el círculo se pierde dentro. */
            style={{ "--sw": item.neon } as React.CSSProperties}
            className="pick-card hud flex cursor-pointer flex-col items-center gap-2 border px-3 py-3"
          >
            <span
              aria-hidden
              className="swatch-dot h-6 w-6 rounded-full border border-white/15"
              style={{ background: item.neon }}
            />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function MotionToggle() {
  const { t } = useLanguage();
  const { reduceMotion, setReduceMotion } = useSettings();

  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 px-1 py-1 transition-colors">
      <span className="min-w-0">
        <span className="hud block text-vector">{t("settings.reduceMotion")}</span>
        <span className="hud mt-1 block text-vector-mid">
          {t("settings.reduceMotionHint")}
        </span>
      </span>

      <input
        type="checkbox"
        checked={reduceMotion}
        onChange={(event) => setReduceMotion(event.target.checked)}
        className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--color-neon)]"
      />
    </label>
  );
}

/* Los mismos controles que el menú de pausa del juego (CONTROLS):
   se guardan en este navegador y el juego los lee al arrancar. */
function GameControlsSection() {
  const controls = useGameControls();
  return <ControlsPanel controls={controls} />;
}

/**
 * Dónde se guarda lo que hay en pantalla ahora mismo.
 *
 * No es un adorno: antes de que existiera el backend, todo esto vivía
 * en este navegador y la línea decía tal cual. Con la fila `profiles`
 * del backend la respuesta depende de si hay sesión —sin cuenta no hay
 * a quién guardárselo— y de si el último cambio ha llegado ya, que es lo
 * que `sync` cuenta.
 */
const STORAGE_LABEL: Record<SettingsSync, string> = {
  local: "settings.storage.local",
  saving: "settings.storage.saving",
  synced: "settings.storage.synced",
  error: "settings.storage.error",
};

export function SettingsPanel() {
  const { t, locale } = useLanguage();
  const { theme, reduceMotion, reset, sync } = useSettings();
  const { status } = useAuth();
  const active = themes.find((item) => item.id === theme) ?? themes[0];

  return (
    <div className="space-y-6">
      <Section title={t("language.label")} hint={t("settings.thisDevice")}>
        <LanguageSwitcher />
      </Section>

      <Section
        title={t("settings.sectionTheme")}
        hint={t("settings.accents", { n: themes.length })}
      >
        <ThemeSwatches />
      </Section>

      <Section title={t("settings.sectionMotion")} hint={t("settings.accessibility")}>
        <MotionToggle />
      </Section>

      <Section title={t("game.controls")} hint={t("settings.thisDevice")}>
        <GameControlsSection />
      </Section>

      {status === "authenticated" && (
        <Section title={t("settings.deleteAccount")} hint={t("settings.noUndo")}>
          <DeleteAccountButton />
        </Section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border border-vector-line px-4 py-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <div>
            <dt className="hud hud-label">{t("language.label")}</dt>
            <dd className="hud hud-value mt-1">{locale.toUpperCase()}</dd>
          </div>
          <div>
            <dt className="hud hud-label">{t("settings.theme")}</dt>
            <dd className="hud glow-text mt-1">{active.label}</dd>
          </div>
          <div>
            <dt className="hud hud-label">{t("settings.motion")}</dt>
            <dd className="hud hud-value mt-1">
              {reduceMotion ? t("settings.reduced") : t("settings.full")}
            </dd>
          </div>
          <div>
            <dt className="hud hud-label">{t("settings.storage")}</dt>
            <dd
              /* `error` es el único que se pinta distinto: los otros
                 son estados normales y ponerlos en alarma cada vez que
                 se guarda sería ruido que nadie lee. `--color-alert` y
                 no el acento del tema, porque un fallo de red no es un
                 color que el usuario haya elegido. */
              className={`hud hud-value mt-1 ${sync === "error" ? "text-alert" : ""}`}
            >
              {t(STORAGE_LABEL[sync] as Parameters<typeof t>[0])}
            </dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={reset}
          className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
        >
          {t("settings.resetDefaults")}
        </button>
      </div>
    </div>
  );
}
