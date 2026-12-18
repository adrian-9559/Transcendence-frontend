"use client";

import { AchievementList } from "@/components/achievements/achievement-list";
import { useLanguage } from "@/components/i18n/language-provider";
import type { AchievementRow } from "@/lib/achievements";

type ProfileAchievement = AchievementRow & {
  unlocked: number;
  top: number;
};

/** Dos filas de la cuadrícula de `/achievements` (3×2 en ordenador). */
const SLOTS = 6;

/**
 * Los 6 logros del perfil. Primero lo último que has desbloqueado y,
 * en los huecos que queden, los más fáciles que aún no tienes (salen
 * apagados). Así nunca sale vacío: un piloto nuevo ve a qué aspirar.
 *
 * «Más fácil» = el que tienes más cerca de su primer nivel (tu valor
 * entre ese umbral). Con todo a cero, gana el orden del catálogo, que
 * ya va de fácil a difícil.
 */
export function pickProfileAchievements(rows: ProfileAchievement[]): ProfileAchievement[] {
  const recent = rows
    .filter((row) => row.unlocked > 0)
    .sort((a, b) => {
      const aTime = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const bTime = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (aTime !== bTime) return bTime - aTime;
      return b.value / b.top - a.value / a.top;
    })
    .slice(0, SLOTS);

  const closeness = (row: ProfileAchievement) => {
    const goal = row.tiers[0] ?? 0;
    return goal > 0 ? Math.min(1, row.value / goal) : 0;
  };
  const locked = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.unlocked === 0)
    .sort((a, b) => closeness(b.row) - closeness(a.row) || a.index - b.index)
    .slice(0, SLOTS - recent.length)
    .map(({ row }) => row);

  return [...recent, ...locked];
}

export function RecentAchievements({ rows }: { rows: ProfileAchievement[] }) {
  const { t } = useLanguage();
  const picked = pickProfileAchievements(rows);

  return (
    <section className="mt-6">
      {picked.length > 0 ? (
        <AchievementList rows={picked} preview />
      ) : (
        <p className="hud-chip py-4 text-vector-dim">{t("ach.noShow")}</p>
      )}
    </section>
  );
}
