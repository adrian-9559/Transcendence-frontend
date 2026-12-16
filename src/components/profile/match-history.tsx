"use client";

import { useCallback, useEffect, useState } from "react";
import { ask } from "@/lib/bridge";
import type { MatchHistory, MatchOutcome } from "@/lib/matches";

/**
 * MATCHES — el historial de partidas del piloto en el perfil.
 *
 * Arriba su HIGH SCORE (la mejor partida, la que cuenta en el ranking)
 * y cuántas ha jugado; debajo las 10 últimas, de la más nueva a la más
 * vieja, y LOAD MORE para seguir. La mejor partida sale marcada. Las
 * partidas de antes de guardar el resultado salen con «—».
 *
 * Lo lee de `GET /api/matches` (la ruta puente) desde el navegador: así
 * el resto del perfil no espera a esta lista para pintarse.
 */

const PAGE = 10;

const OUTCOME_LABEL: Record<MatchOutcome, string> = {
  landed: "LANDED",
  hard: "HARD",
  crash: "CRASH",
};

const points = (value: number) => Math.round(value).toLocaleString("en-US");

/** `1:04` — minutos y segundos de vuelo. */
function flightTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** `16 DEC · 18:04` en la hora del navegador. */
function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
    .toUpperCase();
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${time}`;
}

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; history: MatchHistory };

export function MatchHistorySection() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const history = await ask<MatchHistory>(`/api/matches?limit=${PAGE}&offset=0`);
      setState({ status: "ok", history });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primera carga al montar
    void load();
  }, [load]);

  const loadMore = async () => {
    if (state.status !== "ok") return;
    setMore("loading");
    try {
      const next = await ask<MatchHistory>(
        `/api/matches?limit=${PAGE}&offset=${state.history.entries.length}`,
      );
      setState({
        status: "ok",
        history: {
          ...next,
          entries: [...state.history.entries, ...next.entries],
        },
      });
      setMore("idle");
    } catch {
      setMore("error");
    }
  };

  const history = state.status === "ok" ? state.history : null;
  const best = history?.best ?? null;
  /* Solo una fila marcada como la mejor, aunque haya empates: la más
     nueva de las que la igualan. Sin puntos no hay «mejor». */
  const bestId =
    best !== null && best > 0
      ? history?.entries.find((entry) => entry.score === best)?.id
      : undefined;

  return (
    <section id="matches" className="mt-4 scroll-mt-24 wire p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-vector-line pb-3">
        <h2 className="hud text-vector">MATCHES</h2>
        {history && history.total > 0 ? (
          <span className="hud text-vector-mid">{history.total} PLAYED</span>
        ) : null}
      </div>

      {state.status === "loading" ? (
        <p className="hud text-vector-mid" aria-live="polite">
          LOADING MATCHES…
        </p>
      ) : state.status === "error" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="hud text-alert">YOUR MATCHES ARE NOT AVAILABLE RIGHT NOW</p>
          <button
            type="button"
            onClick={() => void load()}
            className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
          >
            RETRY
          </button>
        </div>
      ) : history && history.total === 0 ? (
        <p className="hud text-vector-mid">NO MATCHES YET — PLAY ONE AND IT SHOWS UP HERE</p>
      ) : history ? (
        <>
          <div className="mb-5">
            <p className="hud-chip text-vector-mid">HIGH SCORE</p>
            <p className="mt-1 flex items-baseline gap-3">
              <span className="hud glow-text !text-[1.5rem] tabular-nums text-vector sm:!text-[1.85rem]">
                {points(best ?? 0)}
              </span>
              <span className="hud-chip text-vector-mid">PTS</span>
            </p>
          </div>

          <ol className="divide-y divide-vector-line border-y border-vector-line">
            {history.entries.map((entry) => {
              const isBest = entry.id === bestId;
              return (
                <li
                  key={entry.id}
                  className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-3 py-3 sm:grid-cols-[8.5rem_1fr_4rem_8rem] ${
                    isBest ? "ring-1 ring-inset ring-vector/25" : ""
                  }`}
                >
                  <span className="hud-chip text-vector-mid">{when(entry.recordedAt)}</span>
                  <span
                    className={`hud flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-nowrap sm:order-none ${
                      entry.outcome === "crash"
                        ? "text-alert"
                        : entry.outcome === "landed"
                          ? "text-neon"
                          : "text-vector"
                    } order-3`}
                  >
                    <span>{entry.outcome ? OUTCOME_LABEL[entry.outcome] : "—"}</span>
                    {isBest ? (
                      <span className="hud-chip border border-neon/60 px-1.5 py-0.5 text-neon">BEST</span>
                    ) : null}
                  </span>
                  <span className="hud-chip order-4 text-right text-vector-mid sm:order-none">
                    {flightTime(entry.timeMs)}
                  </span>
                  <span className="hud order-2 text-right tabular-nums text-vector sm:order-none">
                    {points(entry.score)} PTS
                  </span>
                </li>
              );
            })}
          </ol>

          {history.entries.length < history.total ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={more === "loading"}
                className="hud-chip inline-flex min-h-11 cursor-pointer items-center border border-vector-mid px-4 text-vector transition hover:border-neon hover:text-neon disabled:cursor-wait disabled:opacity-60"
              >
                {more === "loading" ? "LOADING…" : "LOAD MORE"}
              </button>
              {more === "error" ? (
                <span className="hud text-alert">COULD NOT LOAD MORE — TRY AGAIN</span>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
