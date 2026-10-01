import { labChat, labModes, labRuns, labShip, Ship } from "@/lib/lab-mock";

export const metadata = { title: "LAB B — COCKPIT" };

/* ══ B · COCKPIT ════════════════════════════════════════════
   The bet: nothing is more important than anything else. Modes,
   leaderboard and chat are peers, so they get equal weight and equal
   space, and you are looking at a console you operate rather than a
   poster you look at.

   This is the one to try if the social half of the game matters as
   much as the flying — because the chat is never more than a glance
   away, and a run you just finished is next to the people you are
   trying to beat. It also survives four or six modes without a
   redesign, which the two-up split does not.

   The cost is honest: it is a denser, less cinematic screen, and on
   a phone it has to stack.
*/

export default function Cockpit() {
  return (
    <main className="lab">
      <div className="lab-tag">
        <span className="hud glow-text">B · COCKPIT</span>
        <span className="hud text-vector-dim">TODO AL MISMO NIVEL</span>
      </div>

      <div className="cockpit">
        {/* left: what you fly, and what you fly it at */}
        <section className="cockpit-col">
          <h2 className="cockpit-head">SELECT RUN</h2>
          <ul className="cockpit-modes">
            {labModes.map((mode, i) => (
              <li key={mode.id} data-on={i === 0}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="hud text-vector-dim">{mode.index}</span>
                  <span className="hud text-vector-off">{mode.lastPlayed}</span>
                </div>
                <p className="cockpit-mode-title">{mode.title}</p>
                <p className="hud text-vector-dim">{mode.pitch}</p>
                <div className="cockpit-mode-foot">
                  <span className="hud text-vector-off">BEST</span>
                  <span className="hud-value hud text-vector">{mode.best}</span>
                  <span className="hud text-vector-off">RUNS</span>
                  <span className="hud-value hud text-vector">{mode.plays}</span>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="hud cockpit-launch" tabIndex={-1}>
            LAUNCH DESCENT
          </button>
        </section>

        {/* centre: the ship, and only the ship */}
        <section className="cockpit-col cockpit-centre">
          <div className="cockpit-ship">
            <Ship className="h-full w-full" />
          </div>
          <div className="cockpit-readout">
            <span className="hud text-vector-dim">{labShip.name}</span>
            <span className="hud-value hud text-vector">
              HULL {labShip.hull}% · FUEL {labShip.fuel}%
            </span>
          </div>
        </section>

        {/* right: the two things you came back for */}
        <section className="cockpit-col">
          <div>
            <h2 className="cockpit-head">DESCENT · GLOBAL</h2>
            <ol className="cockpit-runs">
              {labRuns.map((r) => (
                <li key={r.rank} data-you={r.you}>
                  <span className="hud-value hud text-vector-dim">
                    {String(r.rank).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="hud block truncate text-vector">
                      {r.pilot}
                    </span>
                    <span className="hud text-vector-off">{r.ship}</span>
                  </span>
                  <span className="hud-value hud text-vector">{r.score}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="cockpit-chat">
            <h2 className="cockpit-head">COMMS</h2>
            <ul className="cockpit-chat-log">
              {labChat.map((m, i) => (
                <li key={i} data-you={m.tone === "you"}>
                  <span className="hud text-vector-off">{m.who}</span>
                  <span className="hud block leading-relaxed text-vector-mid">
                    {m.line}
                  </span>
                </li>
              ))}
            </ul>
            <div className="cockpit-chat-input">
              <span className="hud text-vector-off">TRANSMIT…</span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
