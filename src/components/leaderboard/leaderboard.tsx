"use client";

import { useState, type CSSProperties } from "react";
import { Watcher } from "@/components/shared/eye-tracker";
import { leaderboard } from "@/data/leaderboard";
import { readPilotAvatar } from "@/data/eye";
import { isThemeId } from "@/data/themes";

type Filter = "ALL" | "ENDLESS" | "TIME ATTACK";

const filters: Filter[] = ["ALL", "ENDLESS", "TIME ATTACK"];

const columns = [
  { label: "RANK", align: "left" },
  { label: "PILOT", align: "left" },
  { label: "MODE", align: "left" },
  { label: "SCORE", align: "right" },
  { label: "LANDINGS", align: "right" },
  { label: "FLIGHT TIME", align: "right" },
] as const;

export function Leaderboard() {
  const [filter, setFilter] = useState<Filter>("ALL");

  const rows = leaderboard.filter(
    (entry) => filter === "ALL" || entry.mode === filter,
  );

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
              className={`hud cursor-pointer border px-3 py-1.5 transition-colors ${
                filter === item
                  ? "border-neon bg-neon text-void"
                  : "border-vector-line text-vector-dim hover:text-neon"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="hud text-vector-mid">
          {String(rows.length).padStart(2, "0")} PILOTS
        </span>
      </div>

      <div
        className="wire hidden overflow-x-auto overscroll-x-contain lg:block"
        role="region"
        aria-label="Leaderboard table. Scroll horizontally to see all columns."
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
            {rows.map((entry, index) => {
              const isYou = entry.pilot === "PILOT_001";
              /* La cara sale de la fila, no de los ajustes de quien mira:
                 cada piloto pinta la suya. Normalizada aquí porque el
                 dato viene de fuera (hoy el mock, mañana el backend) y
                 lo raro enseña el avatar por defecto. Quieta (`idle`):
                 catorce caras siguiendo al cursor a la vez no se leen. */
              const mark =
                readPilotAvatar(entry.avatar) ?? { shape: "Cube", eyes: "Slant" };
              const accent = isThemeId(entry.hue) ? entry.hue : null;

              return (
                <tr
                  key={`${entry.pilot}-${entry.mode}`}
                  className={`border-b border-vector-line transition-colors last:border-0 hover:bg-neon/5 ${
                    isYou ? "bg-neon/10" : ""
                  }`}
                >
                  <td
                    className={`hud px-4 py-3 tabular-nums ${
                      index < 3 ? "glow-text" : "text-vector-dim"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </td>
                  <td className="pixel-case px-4 py-3">
                    <span className="flex items-center gap-3">
                      <span
                        className="pilot-mark"
                        data-theme={accent ?? undefined}
                        style={{ "--pilot": "28px" } as CSSProperties}
                        aria-hidden="true"
                      >
                        {entry.avatarUrl ? (
                          <img
                            src={entry.avatarUrl}
                            alt=""
                            width={28}
                            height={28}
                            className="rounded-full object-cover"
                          />
                        ) : (
                          <Watcher
                            size={28}
                            frameSize={28}
                            shape={mark.shape}
                            eyes={mark.eyes}
                            idle
                          />
                        )}
                      </span>
                      <span className={isYou ? "glow-text" : "text-vector"} style={{ fontFamily: 'var(--font-pixel-case)' }}>
                        {entry.pilot}
                        {isYou ? " (YOU)" : ""}
                      </span>
                    </span>
                  </td>
                  <td className="hud px-4 py-3 text-vector-dim">{entry.mode}</td>
                  <td className="hud px-4 py-3 text-right tabular-nums text-vector">
                    {entry.score.toLocaleString("en-US")}
                  </td>
                  <td className="hud px-4 py-3 text-right tabular-nums text-vector-dim">
                    {entry.landings}
                  </td>
                  <td className="hud px-4 py-3 text-right tabular-nums text-vector-dim">
                    {entry.flightTime}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ol
        className="wire divide-y divide-vector-line lg:hidden"
        aria-label="Pilot rankings"
      >
        {rows.map((entry, index) => {
          const isYou = entry.pilot === "PILOT_001";
          const mark =
            readPilotAvatar(entry.avatar) ?? { shape: "Cube", eyes: "Slant" };
          const accent = isThemeId(entry.hue) ? entry.hue : null;

          return (
            <li
              key={`${entry.pilot}-${entry.mode}-mobile`}
              className={`p-3 sm:p-4 ${isYou ? "bg-neon/10" : ""}`}
            >
              <article aria-label={`Rank ${index + 1}: ${entry.pilot}`}>
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <span
                    className={`hud w-7 shrink-0 tabular-nums sm:w-8 ${
                      index < 3 ? "glow-text" : "text-vector-dim"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span
                    className="pilot-mark shrink-0"
                    data-theme={accent ?? undefined}
                    style={{ "--pilot": "28px" } as CSSProperties}
                    aria-hidden="true"
                  >
                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt=""
                        width={28}
                        height={28}
                        className="rounded-full object-cover"
                      />
                    ) : (
                      <Watcher
                        size={28}
                        frameSize={28}
                        shape={mark.shape}
                        eyes={mark.eyes}
                        idle
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-[0.7rem] sm:text-xs ${
                        isYou ? "glow-text" : "text-vector"
                      }`}
                      style={{ fontFamily: "var(--font-pixel-case)" }}
                    >
                      {entry.pilot}{isYou ? " (YOU)" : ""}
                    </p>
                    <p className="hud-chip mt-1 truncate text-vector-mid">
                      {entry.mode}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="hud-chip text-vector-mid">SCORE</p>
                    <p className="hud glow-text tabular-nums text-vector">
                      {entry.score.toLocaleString("en-US")}
                    </p>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-vector-line pt-3 pl-10 sm:pl-11">
                  <div className="min-w-0">
                    <dt className="hud-chip text-vector-mid">LANDINGS</dt>
                    <dd className="hud mt-1 tabular-nums text-vector-dim">
                      {entry.landings}
                    </dd>
                  </div>
                  <div className="min-w-0 text-right">
                    <dt className="hud-chip text-vector-mid">FLIGHT TIME</dt>
                    <dd className="hud mt-1 tabular-nums text-vector-dim">
                      {entry.flightTime}
                    </dd>
                  </div>
                </dl>
              </article>
            </li>
          );
        })}
      </ol>
    </>
  );
}
