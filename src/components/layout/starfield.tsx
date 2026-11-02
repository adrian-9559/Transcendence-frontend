// Fondo de estrellas fijo para toda la página. Determinista (semilla
// fija) para que el SSR y el cliente pinten lo mismo.
const STAR_COUNT = 260;

type Star = { x: number; y: number; r: number; o: number };

function makeStars(): Star[] {
  // mulberry32: PRNG pequeño y estable, sin Math.random() (no determinista).
  let a = 0x9e3779b9;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const stars: Star[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const big = rng() < 0.06;
    stars.push({
      x: rng() * 2000,
      y: rng() * 1200,
      r: big ? 1.6 + rng() * 1.6 : 0.4 + rng() * 1.1,
      o: big ? 0.55 + rng() * 0.35 : 0.18 + rng() * 0.32,
    });
  }
  return stars;
}

const STARS = makeStars();

export function Starfield() {
  return (
    <div aria-hidden="true" className="starfield">
      <svg
        viewBox="0 0 2000 1200"
        preserveAspectRatio="xMidYMid slice"
        className="starfield-svg"
      >
        {STARS.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="var(--color-vector)"
            opacity={s.o}
          />
        ))}
      </svg>
    </div>
  );
}