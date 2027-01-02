"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@/lib/bridge";
import { MATCH_PAGE_SIZE } from "@/lib/match-page-size";
import type { MatchHistory, MatchOutcome } from "@/lib/matches";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";

/**
 * MATCHES — el historial de partidas del piloto.
 *
 * Dos formas, como los logros:
 * - `summary` (en `/profile`): un recuadro con HIGH SCORE, cuántas has
 *   jugado y las 5 últimas, con VIEW ALL a `/matches`. Tamaño fijo: no
 *   empuja lo que va debajo por muchas partidas que tengas.
 * - `full` (en `/matches`): la forma de `/achievements`, una barra de
 *   contadores (HIGH SCORE · PLAYED · LANDED) y debajo el historial
 *   entero por páginas de 15, con PREV / NEXT. Cada página sustituye a
 *   la anterior en vez de sumarse, así que la pantalla tampoco crece.
 *
 * La mejor partida sale con un recuadro tenue (si está en la página).
 * Las partidas de antes de guardar el resultado salen con «—». Lo lee
 * de `GET /api/matches` (la ruta puente) desde el navegador: así el
 * resto de la página no espera a esta lista para pintarse.
 */

const SIZE = MATCH_PAGE_SIZE;

const OUTCOME_LABEL: Record<MatchOutcome, DictKey> = {
  landed: "profile.outcome.landed",
  hard: "profile.outcome.hard",
  crash: "profile.outcome.crash",
};

const points = (value: number) => Math.round(value).toLocaleString("en-US");

/** `1:04` — minutos y segundos de vuelo. */
function flightTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** `16 DEC · 18:04` en la hora del navegador, con el mes en el idioma de la web. */
function when(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date
    .toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "2-digit", month: "short" })
    .replace(".", "")
    .toUpperCase();
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${time}`;
}

type State =
  | { status: "loading"; history: MatchHistory | null }
  | { status: "error"; history: MatchHistory | null }
  | { status: "ok"; history: MatchHistory };

const BUTTON =
  "hud-chip inline-flex min-h-11 cursor-pointer items-center justify-center border border-vector-mid px-4 text-vector transition hover:border-neon hover:text-neon disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-dim disabled:opacity-50";

export function MatchHistorySection({
  variant,
  initial = null,
}: {
  variant: "summary" | "full";
  /** La primera página, si el servidor ya la ha leído. */
  initial?: MatchHistory | null;
}) {
  const { t, locale } = useLanguage();
  const size = SIZE[variant];
  const [page, setPage] = useState(0);
  const [state, setState] = useState<State>(
    initial ? { status: "ok", history: initial } : { status: "loading", history: null },
  );
  /* La primera página ya vino del servidor: no se vuelve a pedir. */
  const skipFirst = useRef(initial !== null);

  /* Al cambiar de página se queda pintada la anterior hasta que llega
     la nueva: sin saltos de altura ni un «LOADING» a pantalla vacía. */
  const load = useCallback(
    async (target: number) => {
      setState((prev) => ({ status: "loading", history: prev.history }));
      try {
        const history = await ask<MatchHistory>(
          `/api/matches?limit=${size}&offset=${target * size}`,
        );
        setState({ status: "ok", history });
      } catch {
        setState((prev) => ({ status: "error", history: prev.history }));
      }
    },
    [size],
  );

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    void load(page);
  }, [load, page]);

  const history = state.history;
  const best = history?.best ?? null;
  const pages = history ? Math.max(1, Math.ceil(history.total / size)) : 1;
  /* Solo una fila marcada como la mejor, aunque haya empates: la más
     nueva de las que la igualan. Sin puntos no hay «mejor». */
  const bestId =
    best !== null && best > 0
      ? history?.entries.find((entry) => entry.score === best)?.id
      : undefined;

  const list = history ? (
    <ol
      className={`divide-y divide-vector-line border-y border-vector-line transition-opacity ${
        state.status === "loading" ? "opacity-50" : ""
      }`}
    >
      {history.entries.map((entry) => {
        const isBest = entry.id === bestId;
        return (
          <li
            key={entry.id}
            className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-3 py-3 sm:grid-cols-[8.5rem_1fr_4rem_8rem] ${
              isBest ? "ring-1 ring-inset ring-vector/25" : ""
            }`}
          >
            <span className="hud-chip text-vector-mid">{when(entry.recordedAt, locale)}</span>
            <span
              className={`hud order-3 flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-nowrap sm:order-none ${
                entry.outcome === "crash"
                  ? "text-alert"
                  : entry.outcome === "landed"
                    ? "text-neon"
                    : "text-vector"
              }`}
            >
              <span>{entry.outcome ? t(OUTCOME_LABEL[entry.outcome]) : "—"}</span>
              {isBest ? (
                <span className="hud-chip border border-neon/60 px-1.5 py-0.5 text-neon">{t("profile.best")}</span>
              ) : null}
            </span>
            <span className="hud-chip order-4 text-right text-vector-mid sm:order-none">
              {flightTime(entry.timeMs)}
            </span>
            <span className="hud order-2 text-right tabular-nums text-vector sm:order-none">
              {points(entry.score)} {t("game.resultPoints")}
            </span>
          </li>
        );
      })}
    </ol>
  ) : null;

  const fallback =
    !history && state.status === "loading" ? (
      <p className="hud text-vector-mid" aria-live="polite">
        {t("profile.loadingMatches")}
      </p>
    ) : !history && state.status === "error" ? (
      <div className="flex flex-wrap items-center gap-3">
        <p className="hud text-alert">{t("profile.matchesUnavailable")}</p>
        <button
          type="button"
          onClick={() => void load(page)}
          className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
        >
          {t("game.retry")}
        </button>
      </div>
    ) : history && history.total === 0 ? (
      <p className="hud text-vector-mid">{t("profile.noMatches")}</p>
    ) : null;

  const pageError =
    history && state.status === "error" ? (
      <p className="hud mt-3 text-alert">{t("profile.loadPageError")}</p>
    ) : null;

  if (variant === "full") {
    /* La barra de contadores es la misma de `/achievements`
       (`achievement-list.tsx`), con sus clases. */
    const stats = [
      { label: t("profile.statHighScore"), value: history ? points(best ?? 0) : "—" },
      { label: t("profile.statPlayed"), value: history ? String(history.total).padStart(2, "0") : "—" },
      { label: t("profile.statLanded"), value: history ? String(history.landed).padStart(2, "0") : "—" },
    ];
    return (
      <div aria-busy={state.status === "loading"}>
        <div className="mb-6 grid grid-cols-3 gap-px border-y border-vector-line bg-vector-line">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="flex min-w-0 flex-col items-center bg-void px-1.5 py-3 text-center sm:px-5 sm:py-4"
            >
              <p className="achievement-stat-label text-vector-dim">{stat.label}</p>
              <p className="achievement-stat-value mt-2 text-vector tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>

        {fallback ?? (
          <>
            {list}
            {pages > 1 ? (
              <nav
                aria-label={t("profile.pagesAria")}
                className="mt-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page === 0 || state.status === "loading"}
                  className={BUTTON}
                >
                  {t("leaderboard.prev")}
                </button>
                <span className="hud text-vector-mid tabular-nums" aria-live="polite">
                  {t("leaderboard.pageOf", { p: page + 1, n: pages })}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= pages - 1 || state.status === "loading"}
                  className={BUTTON}
                >
                  {t("leaderboard.next")}
                </button>
              </nav>
            ) : null}
            {pageError}
          </>
        )}
      </div>
    );
  }

  return (
    <section id="matches" className="mt-4 scroll-mt-24 wire p-5 sm:p-6" aria-busy={state.status === "loading"}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-vector-line pb-3">
        <h2 className="hud text-vector">{t("nav.page.matches")}</h2>
        <div className="flex flex-wrap items-center gap-3">
          {history && history.total > 0 ? (
            <span className="hud text-vector-mid">{t("profile.played", { n: history.total })}</span>
          ) : null}
          {history && history.total > size ? (
            <Link
              href="/matches"
              className="hud-chip inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-vector-mid px-4 text-vector transition hover:border-neon hover:text-neon"
            >
              {t("profile.viewAll")}
            </Link>
          ) : null}
        </div>
      </div>

      {fallback ?? (
        <>
          <div className="mb-5">
            <p className="hud-chip text-vector-mid">{t("profile.statHighScore")}</p>
            <p className="mt-1 flex items-baseline gap-3">
              <span className="hud glow-text !text-[1.5rem] tabular-nums text-vector sm:!text-[1.85rem]">
                {points(best ?? 0)}
              </span>
              <span className="hud-chip text-vector-mid">{t("game.resultPoints")}</span>
            </p>
          </div>
          {list}
          {pageError}
        </>
      )}
    </section>
  );
}
