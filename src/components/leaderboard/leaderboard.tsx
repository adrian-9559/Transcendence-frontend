"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { PilotMark } from "@/components/profile/pilot-mark";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";
import { BridgeError, ask } from "@/lib/bridge";
import { readPilotAvatar } from "@/data/eye";
import {
  guestBest,
  parseGuestMatches,
  readGuestMatchesRaw,
} from "@/lib/guest-matches";
import type {
  LeaderboardData,
  LeaderboardMetric,
  LeaderboardMode,
  LeaderboardPeriod,
  LeaderboardRow,
  LeaderboardScope,
} from "@/lib/leaderboard";

/**
 * La tabla del ranking, leída del backend en vivo.
 *
 * Antes pintaba el mock de `data/leaderboard.ts`; ahora pide
 * `GET /api/leaderboard` con los filtros de la cabecera y pinta lo que
 * vuelva. Dos cosas que vienen de la API y cambian el aspecto:
 *
 *   - El backend devuelve UN valor por fila (`value`), el de la métrica
 *     elegida, no score/landings/time a la vez. Por eso la última
 *     columna cambia de cabecera con el selector y las columnas del
 *     mock (MODE, LANDINGS) se fueron: por fila ya no existen.
 *   - Los modos del backend son `landing` y `race`, que es como además
 *     se titulan los modos del juego, así que los filtros hablan igual
 *     que la API en vez de traducirse por el camino.
 *
 * El filtrado es servidor: cada cambio relee la ruta con la query
 * nueva, porque el ranking se calcula en cada petición (no hay caché)
 * y paginar en cliente solo mentiría sobre el `total`.
 */

/** Filas por página. El backend tope `limit` en 100; 50 es su defecto. */
const PAGE = 50;

const modes: { id: LeaderboardMode; labelKey: DictKey }[] = [
  { id: "all", labelKey: "leaderboard.mode.all" },
  { id: "landing", labelKey: "leaderboard.mode.landing" },
  { id: "race", labelKey: "leaderboard.mode.race" },
];

const periods: { id: LeaderboardPeriod; labelKey: DictKey }[] = [
  { id: "all", labelKey: "leaderboard.period.all" },
  { id: "day", labelKey: "leaderboard.period.day" },
  { id: "week", labelKey: "leaderboard.period.week" },
  { id: "month", labelKey: "leaderboard.period.month" },
];

const scopes: { id: LeaderboardScope; labelKey: DictKey }[] = [
  { id: "all", labelKey: "leaderboard.scope.all" },
  { id: "friends", labelKey: "leaderboard.scope.friends" },
];

/**
 * Las métricas que se pueden elegir. Manda HIGH SCORE: la mejor
 * puntuación de cada piloto en UNA partida (`bestScore`). La suma de
 * todas sus partidas (`score`) no se ofrece: medía cuánto juega cada uno
 * —es la experiencia que sube el nivel—, no quién juega mejor.
 *
 * Tampoco se ofrecen las que el juego no tiene (asteroides, terreno
 * destruido, golpes a jugadores: siempre llegan a 0) ni las sumas de
 * combustible y tiempo de vuelo, que premian gastar más y jugar más,
 * no hacerlo mejor. El backend las sigue aceptando.
 */
const metrics: { id: LeaderboardMetric; labelKey: DictKey }[] = [
  { id: "bestScore", labelKey: "leaderboard.metric.bestScore" },
  { id: "distance", labelKey: "leaderboard.metric.distance" },
  { id: "maxSpeed", labelKey: "leaderboard.metric.maxSpeed" },
  { id: "avgSpeed", labelKey: "leaderboard.metric.avgSpeed" },
  { id: "matchesPlayed", labelKey: "leaderboard.metric.matchesPlayed" },
];

/**
 * Una fila de la tabla. La del invitado (`guest`) no viene del backend:
 * se calcula con sus partidas del navegador, y `rankLabel` es su puesto
 * cuando solo se sabe que va por debajo de esta página («51+»).
 */
type BoardRow = LeaderboardRow & { guest?: true; rankLabel?: string };

/* `sessionStorage` no avisa de cambios en la misma pestaña: basta con
   leerlo al pintar. En el servidor no hay partidas de invitado. */
const noSubscribe = () => () => {};
const noGuestMatches = () => null;

/**
 * La página con el invitado metido donde caería, con las mismas reglas
 * que el `rank()` del backend: empata con quien tenga sus mismos puntos
 * y va detrás de ellos. Quien queda por detrás baja un puesto, como si
 * el invitado estuviera de verdad (si no, saldrían dos «#3»).
 *
 * Si va por debajo de la página y quedan más, sale al final como «51+»;
 * si va por encima (página 2 en adelante), no sale, pero la página
 * entera baja un puesto igual.
 */
function withGuest(
  entries: LeaderboardRow[],
  run: { value: number; matchesPlayed: number },
  offset: number,
  total: number,
): BoardRow[] {
  const behind = (rows: LeaderboardRow[]): BoardRow[] =>
    rows.map((row) => ({ ...row, rank: row.rank + 1 }));

  const below = entries.findIndex((row) => row.value < run.value);
  if (below === 0 && offset > 0) return behind(entries);

  const tie = entries.find((row) => row.value === run.value);
  const next = offset + entries.length + 1;
  const lastPage = offset + entries.length >= total;
  const unknown = below === -1 && !tie && !lastPage;
  const at = below === -1 ? entries.length : below;

  const guestRow: BoardRow = {
    rank: tie?.rank ?? (below === -1 ? next : entries[below].rank),
    ...(unknown ? { rankLabel: `${next}+` } : {}),
    guest: true,
    pilot: { id: "guest", name: "GUEST", level: 0, avatar: null, avatarUrl: null },
    value: run.value,
    matchesPlayed: run.matchesPlayed,
  };

  return [...entries.slice(0, at), guestRow, ...behind(entries.slice(at))];
}

function metricLabel(
  t: (key: DictKey) => string,
  metric: LeaderboardMetric,
): string {
  return t(
    metrics.find((item) => item.id === metric)?.labelKey ??
      "leaderboard.metric.bestScore",
  );
}

/** `1:04:09` — el mismo reloj que usaba el mock, horas siempre. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** El valor formateado según la métrica que lo ordena. */
function formatValue(metric: LeaderboardMetric, value: number): string {
  if (metric === "timeMs") return formatClock(value);
  if (metric === "fuel") {
    return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  }
  return Math.round(value).toLocaleString("en-US");
}

export function Leaderboard() {
  const { t, tm } = useLanguage();
  const { user, isSignedIn } = useAuth();

  const [metric, setMetric] = useState<LeaderboardMetric>("bestScore");
  const [mode, setMode] = useState<LeaderboardMode>("all");
  const [period, setPeriod] = useState<LeaderboardPeriod>("all");
  const [scope, setScope] = useState<LeaderboardScope>("all");
  const [offset, setOffset] = useState(0);
  /* Cambiar de filtro vuelve a la primera página: el offset viejo ya no
     apunta a nada en un ranking recalculado. */
  const reset = () => setOffset(0);

  /* El invitado elige MODE y PERIOD. Su métrica queda fijada en HIGH
     SCORE (sus partidas del navegador solo traen puntos) y el ámbito
     en ALL PILOTS (sin cuenta no hay amigos). Lo que se pide al
     backend es esto, no lo que se quedó elegido en los selectores
     ocultos de métrica/ámbito. */
  const guest = !isSignedIn;
  const shownMetric: LeaderboardMetric = guest ? "bestScore" : metric;
  const shownMode: LeaderboardMode = mode;
  const shownScope: LeaderboardScope = guest ? "all" : scope;

  /* Un intento más cambia la clave y vuelve a disparar la petición:
     el botón RETRY no necesita un conducto propio. */
  const [attempt, setAttempt] = useState(0);

  /* Cada petición se guarda con LA CLAVE de los filtros que la pidieron,
     no aparte: así un cambio de filtro deja de mirar la respuesta
     anterior sin necesidad de apagarla a mano, y mientras llega la
     nueva se ve la pantalla de carga en vez de la tabla vieja. */
  const requestKey = `${shownMetric}|${shownMode}|${period}|${shownScope}|${offset}|${attempt}`;
  const [result, setResult] = useState<{ key: string; data: LeaderboardData } | null>(null);
  /* `unauthorized` (un 401) se guarda aparte del texto: qué decir
     depende de si hay sesión, y eso se decide al pintar. */
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
    unauthorized: boolean;
  } | null>(null);

  useEffect(() => {
    /* `live` se apaga al desmontar o al cambiar de filtro: una respuesta
       tardía de la página anterior no puede pintar encima de la nueva. */
    let live = true;
    const query = new URLSearchParams({
      metric: shownMetric,
      mode: shownMode,
      period,
      scope: shownScope,
      limit: String(PAGE),
      offset: String(offset),
    });

    ask<LeaderboardData>(`/api/leaderboard?${query}`)
      .then((data) => {
        if (live) setResult({ key: requestKey, data });
      })
      .catch((reason: unknown) => {
        if (!live) return;
        setFailure({
          key: requestKey,
          message:
            reason instanceof BridgeError
              ? reason.message
              : t("leaderboard.unavailable"),
          unauthorized: reason instanceof BridgeError && reason.status === 401,
        });
      });

    return () => {
      live = false;
    };
  }, [requestKey, shownMetric, shownMode, period, shownScope, offset]);

  const fresh = result !== null && result.key === requestKey;
  const board = fresh ? result.data : null;
  const failed = failure !== null && failure.key === requestKey ? failure : null;
  /* Un 401 con sesión es que caducó. Sin sesión es un backend que aún
     no abre el ranking a invitados (lo abre `fix/guest-leaderboard`). */
  const guestBlocked = failed !== null && failed.unauthorized && guest;
  const error =
    failed === null
      ? null
      : !failed.unauthorized
        ? failed.message
        : guest
          ? t("leaderboard.signInSee")
          : t("leaderboard.sessionExpired");
  const loading = !fresh && error === null;

  /* Las partidas del invitado en esta pestaña y su mejor puntuación en
     el periodo elegido, con las mismas cuentas que el backend. */
  const guestRaw = useSyncExternalStore(noSubscribe, readGuestMatchesRaw, noGuestMatches);
  const guestRun = useMemo(() => {
    if (!guest) return null;
    const totals = guestBest(parseGuestMatches(guestRaw), period, shownMode);
    return totals.matchesPlayed > 0 ? totals : null;
  }, [guest, guestRaw, period, shownMode]);

  /* `me` es tu posición en el ranking COMPLETO y la página es solo una
     ventana: si tu fila no cae aquí, se añade al final la tuya con la
     posición que dice `me`, que es el «vas el 7.º» de cualquier página.
     El invitado no tiene `me`: su fila se coloca entre las de la página. */
  const rows = useMemo<BoardRow[]>(() => {
    if (!board) return [];

    if (guestRun) return withGuest(board.entries, guestRun, offset, board.total);

    const entries: BoardRow[] = [...board.entries];

    const mine =
      board.me && user && !entries.some((row) => row.pilot.id === user.id)
        ? {
            rank: board.me.rank,
            pilot: {
              id: user.id,
              name: user.name,
              level: user.level ?? 1,
              avatar: user.avatar,
              avatarUrl: user.avatarUrl,
            },
            value: board.me.value,
            matchesPlayed: board.me.matchesPlayed,
          }
        : null;

    return mine ? [...entries, mine] : entries;
  }, [board, user, guestRun, offset]);

  const guestRow = rows.find((row) => row.guest) ?? null;

  /* Con `matchesPlayed` como métrica, la columna de partidas y la del
     valor dirían lo mismo: se pinta una. */
  const showMatches = shownMetric !== "matchesPlayed";
  const columns: { label: string; align: "left" | "right" }[] = [
    { label: t("leaderboard.col.rank"), align: "left" },
    { label: t("leaderboard.col.pilot"), align: "left" },
    { label: t("leaderboard.col.level"), align: "right" },
    ...(showMatches
      ? [{ label: t("leaderboard.col.matches"), align: "right" as const }]
      : []),
    { label: metricLabel(t, shownMetric), align: "right" },
  ];

  const limit = board?.limit ?? PAGE;
  const total = board?.total ?? 0;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));
  const ready = board !== null && !loading;

  /* La cabecera dice qué ranking estás mirando. Con todo por defecto es
     el GLOBAL de siempre; al mover un filtro se enlista solo lo que
     cambia, que es más corto que repetir las tres etiquetas. */
  const headline =
    [
      shownMode !== "all"
        ? modes.find((item) => item.id === shownMode)?.labelKey
        : null,
      period !== "all"
        ? periods.find((item) => item.id === period)?.labelKey
        : null,
      shownScope !== "all"
        ? scopes.find((item) => item.id === shownScope)?.labelKey
        : null,
    ]
      .filter(Boolean)
      .map((key) => t(key as DictKey))
      .join(" · ") || t("leaderboard.global");

  return (
    <>
      <div className="mb-6 flex items-baseline justify-between">
        <h1 className="hud text-vector !text-[1.5rem] sm:!text-[1.85rem]">{t("nav.page.ranking")}</h1>
        <span className="hud text-vector-mid">{headline}</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("leaderboard.modeAria")}>
          {modes.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                reset();
              }}
              aria-pressed={mode === item.id}
              className={`hud cursor-pointer border px-3 py-1.5 transition-colors ${
                mode === item.id
                  ? "border-neon bg-neon text-void"
                  : "border-vector-line text-vector-dim hover:text-neon"
              }`}
            >
              {t(item.labelKey)}
            </button>
          ))}
        </div>
        <span className="ml-auto hud text-vector-mid" aria-live="polite">
          {t("leaderboard.pilots", { n: String(total).padStart(2, "0") })}
        </span>
      </div>

      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        {guest ? null : (
          <label
            className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2"
            htmlFor="leaderboard-metric"
          >
            <span className="hud-chip text-vector-dim">{t("leaderboard.metric")}</span>
            <span className="relative block min-w-0">
              <select
                id="leaderboard-metric"
                value={metric}
                onChange={(event) => {
                  setMetric(event.target.value as LeaderboardMetric);
                  reset();
                }}
                className="hud-chip min-h-11 w-full appearance-none border border-vector-line bg-void py-2 pl-3 pr-10 text-vector outline-none transition-colors hover:border-vector-mid focus:border-neon focus-visible:ring-1 focus-visible:ring-neon"
              >
                {metrics.map((item) => (
                  <option key={item.id} value={item.id}>
                    {t(item.labelKey)}
                  </option>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-vector-mid transition-colors"
              >
                ⌄
              </span>
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("leaderboard.periodAria")}>
            <span className="hud-chip text-vector-dim">{t("leaderboard.period")}</span>
            {periods.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPeriod(item.id);
                  reset();
                }}
                aria-pressed={period === item.id}
                className={`hud cursor-pointer border px-3 py-1.5 transition-colors ${
                  period === item.id
                    ? "border-neon bg-neon text-void"
                    : "border-vector-line text-vector-dim hover:text-neon"
                }`}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </div>

          {guest ? null : (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("leaderboard.scopeAria")}>
              <span className="hud-chip text-vector-dim">{t("leaderboard.who")}</span>
              {scopes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setScope(item.id);
                    reset();
                  }}
                  aria-pressed={scope === item.id}
                  className={`hud cursor-pointer border px-3 py-1.5 transition-colors ${
                    scope === item.id
                      ? "border-neon bg-neon text-void"
                      : "border-vector-line text-vector-dim hover:text-neon"
                  }`}
                >
                  {t(item.labelKey)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {guest && !error ? (
        <div className="wire mb-4 flex flex-wrap items-center justify-between gap-4 border-neon p-4">
          <div className="min-w-0">
            <p className="hud glow-text text-vector">
              {guestRow
                ? t("leaderboard.guestWouldBe", {
                    rank: guestRow.rankLabel ?? guestRow.rank,
                    points: formatValue("score", guestRow.value),
                  })
                : guestRun
                  ? t("leaderboard.guestBest", { points: formatValue("score", guestRun.value) })
                  : t("leaderboard.guestPlay")}
            </p>
            <p className="hud-chip mt-1 text-vector-mid">
              {t("leaderboard.guestNotSaved")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {guestRun ? null : (
              <Link
                href="/game"
                className="hud cursor-pointer border border-vector-line px-4 py-2 text-vector-dim transition-colors hover:border-neon hover:text-neon"
              >
                {t("game.play")}
              </Link>
            )}
            <Link
              href="/signin?next=/leaderboard"
              className="hud cursor-pointer border border-neon bg-neon px-4 py-2 text-void transition-colors hover:bg-transparent hover:text-neon"
            >
              {t("auth.signIn")}
            </Link>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="wire flex flex-col items-center gap-4 p-8 text-center">
          <p className="hud text-vector-mid">{tm(error)}</p>
          {guestBlocked ? (
            <Link
              href="/signin?next=/leaderboard"
              className="hud cursor-pointer border border-neon px-4 py-2 text-neon transition-colors hover:bg-neon hover:text-void"
            >
              {t("auth.signIn")}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="hud cursor-pointer border border-neon px-4 py-2 text-neon transition-colors hover:bg-neon hover:text-void"
            >
              {t("game.retry")}
            </button>
          )}
        </div>
      ) : !board && loading ? (
        <div className="wire p-8 text-center">
          <p className="hud text-vector-mid">{t("leaderboard.loading")}</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="wire p-8 text-center">
          <p className="hud text-vector-mid">{t("leaderboard.noMatch")}</p>
        </div>
      ) : (
        <>
          <div
            className="wire hidden overflow-x-auto overscroll-x-contain lg:block"
            role="region"
            aria-label={t("leaderboard.tableAria")}
            tabIndex={0}
          >
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr className="border-b border-vector-line">
                  {columns.map((column) => (
                    <th
                      key={column.label}
                      scope="col"
                      className={`hud px-4 py-3 text-vector-dim ${
                        column.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isYou = row.guest === true || (user !== null && row.pilot.id === user.id);
                  const name = row.guest ? t("leaderboard.guest") : (row.pilot.name ?? t("leaderboard.unnamed"));
                  const mark = readPilotAvatar(row.pilot.avatar);

                  return (
                    <tr
                      key={`${row.pilot.id}-${row.rank}`}
                      className={`border-b border-vector-line transition-colors last:border-0 hover:bg-neon/5 ${
                        isYou ? "bg-neon/10" : ""
                      }`}
                    >
                      <td
                        className={`hud px-4 py-3 tabular-nums ${
                          row.rank <= 3 ? "glow-text" : "text-vector-dim"
                        }`}
                      >
                        {row.rankLabel ?? String(row.rank).padStart(2, "0")}
                      </td>
                      <td className="pixel-case px-4 py-3">
                        <span className="flex items-center gap-3">
                          <PilotMark
                            avatar={row.pilot.avatar}
                            avatarUrl={row.pilot.avatarUrl}
                            hue={mark?.color ?? null}
                            size={28}
                          />
                          {row.guest ? (
                            <span
                              className={isYou ? "glow-text" : "text-vector"}
                              style={{ fontFamily: "var(--font-pixel-case)" }}
                            >
                              {name}
                              {isYou ? ` (${t("chat.you")})` : ""}
                            </span>
                          ) : (
                            <Link
                              href={`/achievements/${encodeURIComponent(row.pilot.id)}`}
                              className={
                                isYou
                                  ? "glow-text hover:text-neon"
                                  : "text-vector hover:text-neon"
                              }
                              style={{ fontFamily: "var(--font-pixel-case)" }}
                            >
                              {name}
                              {isYou ? ` (${t("chat.you")})` : ""}
                            </Link>
                          )}
                        </span>
                      </td>
                      <td className="hud px-4 py-3 text-right tabular-nums text-vector-dim">
                        {row.guest ? "—" : row.pilot.level}
                      </td>
                      {showMatches ? (
                        <td className="hud px-4 py-3 text-right tabular-nums text-vector-dim">
                          {row.matchesPlayed}
                        </td>
                      ) : null}
                      <td className="hud px-4 py-3 text-right tabular-nums text-vector">
                        {formatValue(shownMetric, row.value)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ol
            className="wire divide-y divide-vector-line lg:hidden"
            aria-label={t("leaderboard.pilotRankingsAria")}
          >
            {rows.map((row) => {
              const isYou = row.guest === true || (user !== null && row.pilot.id === user.id);
              const name = row.guest ? t("leaderboard.guest") : (row.pilot.name ?? t("leaderboard.unnamed"));
              const mark = readPilotAvatar(row.pilot.avatar);

              return (
                <li
                  key={`${row.pilot.id}-${row.rank}-mobile`}
                  className={`p-3 sm:p-4 ${isYou ? "bg-neon/10" : ""}`}
                >
                  <article aria-label={t("leaderboard.rankAria", { rank: row.rank, name })}>
                    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                      <span
                        className={`hud w-7 shrink-0 tabular-nums sm:w-8 ${
                          row.rank <= 3 ? "glow-text" : "text-vector-dim"
                        }`}
                      >
                        {row.rankLabel ?? String(row.rank).padStart(2, "0")}
                      </span>
                      <PilotMark
                        avatar={row.pilot.avatar}
                        avatarUrl={row.pilot.avatarUrl}
                        hue={mark?.color ?? null}
                        size={28}
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        {row.guest ? (
                          <p
                            className={`truncate text-[0.7rem] sm:text-xs ${
                              isYou ? "glow-text" : "text-vector"
                            }`}
                            style={{ fontFamily: "var(--font-pixel-case)" }}
                          >
                            {name}
                            {isYou ? ` (${t("chat.you")})` : ""}
                          </p>
                        ) : (
                          <Link
                            href={`/achievements/${encodeURIComponent(row.pilot.id)}`}
                            className={`block truncate text-[0.7rem] sm:text-xs ${
                              isYou ? "glow-text" : "text-vector"
                            }`}
                            style={{ fontFamily: "var(--font-pixel-case)" }}
                          >
                            {name}
                            {isYou ? ` (${t("chat.you")})` : ""}
                          </Link>
                        )}
                        <p className="hud-chip mt-1 truncate text-vector-mid">
                          {row.guest ? t("leaderboard.notSaved") : t("leaderboard.lv", { n: row.pilot.level })}
                          {showMatches ? ` · ${t("leaderboard.matchesCount", { n: row.matchesPlayed })}` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="hud-chip text-vector-mid">{metricLabel(t, shownMetric)}</p>
                        <p className="hud glow-text tabular-nums text-vector">
                          {formatValue(shownMetric, row.value)}
                        </p>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {ready && total > limit ? (
        <nav
          className="mt-6 flex items-center justify-between gap-4"
          aria-label={t("leaderboard.pagesAria")}
        >
          <button
            type="button"
            onClick={() => setOffset(Math.max(0, offset - limit))}
            disabled={offset === 0}
            className="hud cursor-pointer border border-vector-line px-4 py-2 text-vector-dim transition-colors enabled:hover:border-neon enabled:hover:text-neon disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("leaderboard.prev")}
          </button>
          <span className="hud tabular-nums text-vector-mid">
            {t("leaderboard.pageOf", { p: page, n: pages })}
          </span>
          <button
            type="button"
            onClick={() => setOffset(offset + limit)}
            disabled={offset + limit >= total}
            className="hud cursor-pointer border border-vector-line px-4 py-2 text-vector-dim transition-colors enabled:hover:border-neon enabled:hover:text-neon disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("leaderboard.next")}
          </button>
        </nav>
      ) : null}
    </>
  );
}
