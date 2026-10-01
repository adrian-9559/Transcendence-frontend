import { labModes, labRuns, labShip, Ship } from "@/lib/lab-mock";

export const metadata = { title: "LAB A — HANGAR" };

/* ══ A · HANGAR ═════════════════════════════════════════════
   The bet: the ship is the subject and the screen belongs to it. The
   modes are not content below a hero, they are the rail you pick a
   mission off, sitting on the ship rather than under a poster about
   it. Leaderboard and chat are peripheral chrome at the edges, which
   is where they belong when what you came to do is fly.

   This is the one to try if you mostly arrive knowing what you want
   to play. One click from landing to a run.
*/

export default function Hangar() {
  return (
    <main className="lab lab-hangar">
      <div className="lab-tag">
        <span className="hud glow-text">A · HANGAR</span>
        <span className="hud text-vector-dim">LA NAVE ES EL SUJETO</span>
      </div>

      <div className="hangar">
        {/* the stage: the ship, big, with the ground under it */}
        <div className="hangar-stage">
        <Ship className="hangar-ship" />
        <div className="hangar-hud">
          <span className="hud text-vector-dim">HULL</span>
          <span className="hud-value hud text-vector">{labShip.hull}%</span>
          <span className="hud text-vector-dim">FUEL</span>
          <span className="hud-value hud text-vector">{labShip.fuel}%</span>
        </div>
        <div className="hangar-name">
          <p className="hud text-vector-dim">{labShip.class}</p>
          <p className="tracking-title glow-text text-[clamp(1.5rem,5vw,3.25rem)] leading-none">
            {labShip.name}
          </p>
        </div>
        </div>

        {/* the periphery: the things that are not the reason you came */}
        <aside className="hangar-rail-side">
          <section className="hangar-panel">
            <h3 className="hud text-vector-dim">DESCENT · TOP</h3>
            <ol className="hangar-runs">
              {labRuns.slice(0, 3).map((r) => (
                <li key={r.rank} data-you={r.you}>
                  <span className="hud-value hud text-vector-dim">{r.rank}</span>
                  <span className="hud grow truncate text-vector">
                    {r.pilot}
                  </span>
                  <span className="hud-value hud text-vector-mid">{r.score}</span>
                </li>
              ))}
            </ol>
          </section>
          <p className="hangar-note">
            The rail sits ON the ship, not below a poster about it.
            Mode count is the only thing that can break this, and the
            answer is that the rail scrolls sideways.
          </p>
        </aside>

        {/* the rail: pick a mission, see your record, go */}
        <div className="hangar-rail">
        {labModes.map((mode, i) => {
          const on = i === 0;
          return (
            <article key={mode.id} className="hangar-mission" data-on={on}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="hud text-vector-dim">{mode.index}</span>
                <span className="hud text-vector-dim">{mode.lastPlayed}</span>
              </div>
              <h2 className="hangar-mission-title">{mode.title}</h2>
              <p className="hud text-vector-dim">{mode.pitch}</p>
              <dl className="hangar-mission-stats">
                <div>
                  <dt className="hud text-vector-off">BEST</dt>
                  <dd className="hud-value hud text-vector">{mode.best}</dd>
                </div>
                <div>
                  <dt className="hud text-vector-off">RUNS</dt>
                  <dd className="hud-value hud text-vector">{mode.plays}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="hud hangar-play"
                data-on={on}
                tabIndex={-1}
              >
                {on ? "PLAY" : "SELECT"}
              </button>
            </article>
          );
        })}
      </div>
      </div>
    </main>
  );
}
