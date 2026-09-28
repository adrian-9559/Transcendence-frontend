import { achievements } from "@/data/achievements";

export const metadata = {
  title: "ACHIEVEMENTS — LUNAR LANDER",
};

export default function AchievementsPage() {
  const unlocked = achievements.filter((item) => item.unlocked).length;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">ACHIEVEMENTS</h1>
        <span className="hud text-vector-mid">
          {String(unlocked).padStart(2, "0")} /{" "}
          {String(achievements.length).padStart(2, "0")} UNLOCKED
        </span>
      </div>

      <div className="mb-10 h-px w-full bg-vector-line">
        <div
          className="h-px bg-neon shadow-[0_0_8px_rgba(34,229,255,0.8)]"
          style={{ width: `${(unlocked / achievements.length) * 100}%` }}
        />
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {achievements.map((item) => (
          <li
            key={item.code}
            className={`wire flex flex-col gap-4 p-5 transition-colors ${
              item.unlocked
                ? "hover:border-neon/50"
                : "opacity-40 hover:opacity-60"
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <span className="hud text-vector-mid">{item.code}</span>
              <span
                className={`hud ${item.unlocked ? "glow-text" : "text-vector-mid"}`}
              >
                {item.unlocked ? "UNLOCKED" : "LOCKED"}
              </span>
            </div>
            <h2
              className={`tracking-title text-lg leading-none ${
                item.unlocked ? "text-neon" : "text-vector"
              }`}
            >
              {item.title}
            </h2>
            <p className="hud text-[0.8125rem] leading-relaxed text-vector-dim">
              {item.description}
            </p>
          </li>
        ))}
      </ul>

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — WIRED TO PLAYER PROFILE ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
