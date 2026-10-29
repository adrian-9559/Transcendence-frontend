import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { AchievementRow } from "@/lib/achievements";

type RecentAchievement = AchievementRow & {
  unlocked: number;
  top: number;
};

function ordinal(index: number) {
  return ["I", "II", "III"][index] ?? String(index + 1);
}

function formatDate(value?: string) {
  if (!value) return "DATE NOT AVAILABLE";

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  }).format(new Date(value));
}

export function RecentAchievements({ rows }: { rows: RecentAchievement[] }) {
  const recent = rows
    .filter((row) => row.unlocked > 0)
    .sort((a, b) => {
      const aTime = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const bTime = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (aTime !== bTime) return bTime - aTime;
      return b.value / b.top - a.value / a.top;
    })
    .slice(0, 4);

  return (
    <section className="mt-6" aria-labelledby="recent-achievements-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-vector-line pb-3">
        <div>
          <h3 id="recent-achievements-title" className="hud text-vector">RECENT UNLOCKS</h3>
        </div>
        <Link
          href="/achievements"
          className="hud-chip inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-vector-mid px-4 text-vector transition hover:border-neon hover:text-neon"
        >
          VIEW ALL <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </div>

      {recent.length > 0 ? (
        <ul className="divide-y divide-vector-line">
          {recent.map((row) => (
            <li key={row.code} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <p className="recent-achievement-title text-vector">{row.title}</p>
                <p className="hud-chip mt-2 text-neon">
                  {row.tiers.length === 1 ? "GOAL COMPLETE" : `LEVEL ${ordinal(row.unlocked - 1)} UNLOCKED`}
                </p>
              </div>
              <time className="recent-achievement-date shrink-0 text-vector-dim sm:text-right" dateTime={row.updatedAt}>
                {formatDate(row.updatedAt)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hud-chip py-4 text-vector-dim">NO UNLOCKS TO SHOW YET</p>
      )}
    </section>
  );
}
