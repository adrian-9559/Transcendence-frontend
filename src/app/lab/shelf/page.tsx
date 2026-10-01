import { labModes, labShip, Ship } from "@/lib/lab-mock";

export const metadata = { title: "LAB C — SHELF" };

/* ══ C · SHELF ═══════════════════════════════════════════════
   The bet: the smallest thing that is still a launcher. Two panels,
   one per mode, full height, click and you are in. Nothing above
   them, nothing in the way.

   This is the honest descendant of the split-screen: same idea — one
   panel per mode, side by side, take up the screen — with the
   theatre taken out. No diagonal, no magnifier, no dead band, no
   scroll cue, because none of those were solving a problem a launcher
   has. What is left is the part that was always good: one big choice
   per mode, made by clicking it.

   Try this one if you liked the split and it was the LAYOUT you liked
   rather than the effects. It also takes a third mode badly and a
   fourth not at all, so it is a two-mode screen by construction.
*/

export default function Shelf() {
  return (
    <main className="lab">
      <div className="lab-tag">
        <span className="hud glow-text">C · SHELF</span>
        <span className="hud text-vector-dim">EL LANZADOR MINIMO</span>
      </div>

      <div className="shelf">
        {labModes.map((mode) => (
          <section key={mode.id} className="shelf-slot">
            <div className="shelf-slot-head">
              <span className="hud text-vector-dim">{mode.index}</span>
              <span className="hud text-vector-off">{mode.lastPlayed}</span>
            </div>

            <Ship className="shelf-ship" />

            <div className="shelf-slot-foot">
              <h2 className="shelf-title glow-text">{mode.title}</h2>
              <p className="hud text-vector-dim">{mode.pitch}</p>
              <dl className="shelf-stats">
                <div>
                  <dt className="hud text-vector-off">BEST</dt>
                  <dd className="hud-value hud text-vector">{mode.best}</dd>
                </div>
                <div>
                  <dt className="hud text-vector-off">RUNS</dt>
                  <dd className="hud-value hud text-vector">{mode.plays}</dd>
                </div>
              </dl>
              <button type="button" className="hud shelf-play" tabIndex={-1}>
                PLAY
              </button>
            </div>
          </section>
        ))}
      </div>

      <p className="shelf-note">
        {labShip.name} · the strip below is the only furniture, and it
        holds the leaderboard and comms. A two-mode screen by
        construction: the third mode has nowhere to go.
      </p>
    </main>
  );
}
