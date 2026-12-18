"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { formatAchievementValue, type Achievement } from "@/data/achievements";
import { useLanguage } from "@/components/i18n/language-provider";
import { DICTIONARIES, type DictKey, type Locale } from "@/lib/i18n";

/** La unidad de un logro (viene del catálogo en inglés) en el idioma de la web. */
function unitLabel(unit: string, locale: Locale): string {
  const key = `ach.unit.${unit}`;
  return key in DICTIONARIES[locale] ? DICTIONARIES[locale][key as DictKey] : unit;
}

type AchievementRow = Achievement & {
  value: number;
  unlocked: number;
  top: number;
};

type AchievementListProps = {
  rows: AchievementRow[];
  /**
   * El resumen del perfil: solo la cuadrícula, sin contadores, buscador
   * ni filtros, en el orden en que llegan las filas, y los logros
   * bloqueados apagados. Abrir el detalle funciona igual.
   */
  preview?: boolean;
};

const levelNames = ["ROOKIE", "VETERAN", "ELITE"];

function ordinal(index: number) {
  return ["I", "II", "III"][index] ?? String(index + 1);
}

function PixelCheck({ size = "regular" }: { size?: "regular" | "small" }) {
  return (
    <span className={`pixel-check pixel-check-${size}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

function PixelDiamond({ locked = false }: { locked?: boolean }) {
  const check = new Set(["7:4", "8:5", "7:6", "6:7", "5:8"]);

  return (
    <span className={`pixel-diamond${locked ? " pixel-diamond-locked" : ""}`} aria-hidden="true">
      {Array.from({ length: 13 }, (_, row) => (
        <span className="pixel-diamond-row" key={row}>
          {Array.from({ length: 13 }, (_, column) => {
            const distance = Math.abs(column - 6) + Math.abs(row - 6);
            // Two grid cells for a continuous, consistently thick pixel edge.
            const edge = locked ? distance === 6 : distance === 5 || distance === 6;
            const inside = distance < (locked ? 6 : 5);
            const key = `${row}:${column}`;
            const icon = !locked && check.has(key);
            const className = edge
              ? "pixel-diamond-edge"
              : icon
                ? "pixel-diamond-check"
                : inside
                  ? "pixel-diamond-inner"
                  : "pixel-diamond-empty";
            return <i className={className} key={column} />;
          })}
        </span>
      ))}
    </span>
  );
}

export function AchievementList({ rows, preview = false }: AchievementListProps) {
  const { t, locale } = useLanguage();
  const achText = (item: AchievementRow, field: "title" | "description") => {
    const key = `ach.${item.code}.${field === "title" ? "title" : "desc"}` as DictKey;
    return key in DICTIONARIES[locale] ? t(key) : item[field];
  };
  const [filter, setFilter] = useState<"all" | "progress" | "complete">("all");
  const [sort, setSort] = useState<"progress" | "name">("progress");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AchievementRow | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeDialog = useCallback(() => {
    if (!selected || isClosing) return;

    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      setSelected(null);
      setIsClosing(false);
      triggerRef.current?.focus();
    }, 360);
  }, [isClosing, selected]);

  useEffect(() => {
    if (!selected) return;

    const dialog = dialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable?.[0];
    const last = focusable?.[focusable.length - 1];
    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDialog();
      } else if (event.key === "Tab" && first && last) {
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, selected]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const totalTiers = rows.reduce((sum, item) => sum + item.tiers.length, 0);
  const unlockedTiers = rows.reduce((sum, item) => sum + item.unlocked, 0);
  const completed = rows.filter((item) => item.unlocked === item.tiers.length).length;
  const normalizedQuery = query
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
  const visibleRows = preview ? rows : rows
    .filter((item) => {
      if (filter === "complete") return item.unlocked === item.tiers.length;
      if (filter === "progress") return item.unlocked > 0 && item.unlocked < item.tiers.length;
      return true;
    })
    .filter((item) => {
      if (!normalizedQuery) return true;
      return [achText(item, "title"), achText(item, "description"), item.title, item.description, item.code].some((field) =>
        field
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      );
    })
    .sort((a, b) => {
      if (sort === "name") return achText(a, "title").localeCompare(achText(b, "title"));
      return b.value / b.top - a.value / a.top;
    });

  return (
    <div>
      {!preview && (
      <>
      <div className="mb-6 grid grid-cols-3 gap-px border-y border-vector-line bg-vector-line">
        {[
          { label: t("ach.levelsUnlocked"), value: `${String(unlockedTiers).padStart(2, "0")} / ${totalTiers}` },
          { label: t("ach.mastered"), value: `${String(completed).padStart(2, "0")} / ${rows.length}` },
          { label: t("ach.completion"), value: `${totalTiers === 0 ? 0 : Math.round((unlockedTiers / totalTiers) * 100)}%` },
        ].map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col items-center bg-void px-1.5 py-3 text-center sm:px-5 sm:py-4">
            <p className="achievement-stat-label text-vector-dim">{stat.label}</p>
            <p className="achievement-stat-value mt-2 text-vector tabular-nums">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_auto_auto] xl:items-center">
        <label className="flex min-h-11 min-w-0 items-center gap-3 border border-vector-line px-3 focus-within:border-neon">
          <Search aria-hidden="true" size={16} className="shrink-0 text-vector-dim" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("ach.searchPlaceholder")}
            aria-label={t("ach.searchAria")}
            className="hud-chip min-w-0 flex-1 bg-transparent text-vector outline-none placeholder:text-vector-mid"
          />
        </label>
        <div className="grid min-w-0 grid-cols-3 border border-vector-line" role="tablist" aria-label={t("ach.filterAria")}>
          {([
            ["all", t("ach.filter.all")],
            ["progress", t("ach.filter.progress")],
            ["complete", t("ach.filter.complete")],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={`hud-chip flex min-h-11 min-w-0 items-center justify-center px-1 text-[0.75rem] transition-colors sm:px-3 sm:text-[0.875rem] ${
                filter === value ? "bg-neon text-void" : "text-vector-mid hover:text-neon"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
          <label className="hud-chip text-vector-dim" htmlFor="achievement-sort">{t("ach.sort")}</label>
          <div className="achievement-sort-control relative min-w-0">
            <select
              id="achievement-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as "progress" | "name")}
              className="hud-chip min-h-11 w-full appearance-none border border-vector-line bg-void py-2 pl-3 pr-10 text-vector outline-none transition-colors hover:border-vector-mid focus:border-neon focus-visible:ring-1 focus-visible:ring-neon"
            >
              <option value="progress">{t("ach.sortProgress")}</option>
              <option value="name">{t("ach.sortName")}</option>
            </select>
            <span aria-hidden="true" className="achievement-sort-chevron pointer-events-none absolute inset-y-0 right-3 flex items-center text-vector-mid transition-colors">⌄</span>
          </div>
        </div>
      </div>

      </>
      )}

      <ul className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${preview ? "lg:grid-cols-3" : "xl:grid-cols-3"}`}>
        {visibleRows.map((item, index) => {
          const complete = item.unlocked === item.tiers.length;
          const inProgress = item.unlocked > 0 && !complete;
          const singleGoal = item.tiers.length === 1;
          const ratio = Math.min(item.value / item.top, 1);
          const nextTier = item.tiers[item.unlocked];
          const className = complete
            ? t("ach.eliteClass")
            : inProgress
              ? t("ach.classNamed", {
                  name: t(
                    (["ach.class.rookie", "ach.class.veteran", "ach.class.elite"][
                      item.unlocked - 1
                    ] ?? "ach.class.veteran") as DictKey,
                  ),
                })
              : t("ach.locked");
          return (
            <li
              key={item.code}
              /* En el perfil, dos filas como mucho: 2 tarjetas en el
                 móvil, 4 (2×2) en tablet y 6 (3×2) en ordenador. */
              className={
                preview && index >= 4
                  ? "hidden lg:block"
                  : preview && index >= 2
                    ? "hidden sm:block"
                    : undefined
              }
            >
              <button
                type="button"
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  setIsClosing(false);
                  setSelected(item);
                }}
                aria-label={t("ach.viewAria", { title: achText(item, "title") })}
                className={`achievement-tile group relative flex h-full w-full min-h-52 flex-col overflow-hidden border p-4 text-left transition duration-200 hover:-translate-y-0.5 focus-visible:border-neon ${
                  complete ? "achievement-tile-complete" : item.unlocked > 0 ? "achievement-tile-active" : ""
                } ${preview && item.unlocked === 0 ? "achievement-tile-locked" : ""}`}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <span className={`hud-chip ${complete ? "text-neon" : "text-vector-mid"}`}>{className}</span>
                  <span className="hud-chip shrink-0 text-vector-dim">{item.code}</span>
                </div>
                <div className="flex items-start gap-3">
                  <PixelDiamond locked={!inProgress && !complete} />
                  <div className="min-w-0 pt-1">
                    <h3 className="hud mt-2 line-clamp-2 text-base font-bold leading-relaxed text-vector">
                      {achText(item, "title")}
                    </h3>
                  </div>
                </div>

                <div className="mt-auto pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className={`hud-chip ${complete ? "text-neon" : "text-vector-mid"}`}>
                      {complete
                        ? singleGoal
                          ? t("ach.goalComplete")
                          : t("ach.allLevels")
                        : nextTier
                          ? singleGoal
                            ? t("ach.goal")
                            : t("ach.nextLevel", { o: ordinal(item.unlocked) })
                          : t("ach.completeShort")}
                    </span>
                    <span className={`hud-chip ${complete ? "text-neon" : "text-vector-mid"}`}>{item.unlocked}/{item.tiers.length}</span>
                  </div>
                  <div
                    className="flex gap-1.5"
                    aria-label={t("ach.levelsAria", {
                      n: item.unlocked,
                      total: item.tiers.length,
                    })}
                  >
                    {item.tiers.map((tier, index) => (
                      <span key={tier} className={`achievement-pip h-1.5 flex-1 ${index < item.unlocked ? "achievement-pip-on" : ""}`} />
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-vector-mid">
                    <span className="hud-chip truncate">{complete ? t("ach.achievementComplete") : nextTier ? `${formatAchievementValue(item.value)} / ${formatAchievementValue(nextTier)} ${unitLabel(item.unit, locale)}` : t("ach.allMilestones")}</span>
                    <span className="hud-chip shrink-0">{Math.round(ratio * 100)}%</span>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {visibleRows.length === 0 && (
        <p className="border border-vector-line py-8 text-center hud-chip text-vector-mid">
          {normalizedQuery ? t("ach.noMatching") : t("ach.noInFilter")}
        </p>
      )}

      {selected && (
        <div
          className={`achievement-overlay fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4 sm:p-6 ${
            isClosing ? "achievement-overlay-closing" : ""
          }`}
          onClick={(event) => { if (event.target === event.currentTarget) closeDialog(); }}
          role="presentation"
        >
          <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="achievement-detail-title" tabIndex={-1} className="achievement-dialog wire relative my-auto">
            <button type="button" onClick={closeDialog} aria-label={t("ach.closeDetails")} className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center border border-vector-line text-vector-mid transition hover:border-neon hover:text-neon"><X size={18} aria-hidden="true" /></button>
            <div className="flex items-center justify-between gap-4 pr-12">
              <p className={`hud-chip ${selected.unlocked === selected.tiers.length ? "text-neon" : "text-vector-mid"}`}>
                {selected.unlocked === selected.tiers.length
                  ? t("ach.eliteClass")
                  : selected.unlocked > 0
                    ? t("ach.classNamed", {
                        name: t(
                          (["ach.class.rookie", "ach.class.veteran", "ach.class.elite"][
                            selected.unlocked - 1
                          ] ?? "ach.class.veteran") as DictKey,
                        ),
                      })
                    : t("ach.locked")}
              </p>
              <p className="hud-chip text-vector-dim">{selected.code}</p>
            </div>
            <div className="mt-6 flex items-start gap-5 sm:gap-7">
              <PixelDiamond locked={selected.unlocked === 0} />
              <div className="min-w-0 flex-1 pr-6">
                <h3 id="achievement-detail-title" className={`hud mt-1 text-2xl leading-snug sm:text-3xl ${selected.unlocked === selected.tiers.length ? "text-neon" : "text-vector"}`}>{achText(selected, "title")}</h3>
                <p className="pixel-case mt-4 max-w-[58ch] text-xs leading-[1.9] text-vector-dim sm:text-sm">{achText(selected, "description")}</p>
              </div>
            </div>
            <div className="mt-7 border-t border-vector-line pt-5">
              <p className="hud-chip mb-4 text-vector-dim">{selected.tiers.length === 1 ? t("ach.goal") : t("ach.levels")}</p>
              <ol className="space-y-3">
                {selected.tiers.map((tier, index) => {
                  const unlocked = index < selected.unlocked;
                  const next = index === selected.unlocked && !unlocked;
                  return (
                    <li key={tier} className={`flex items-center gap-3 border p-3 ${unlocked ? "achievement-milestone-on" : next ? "achievement-milestone-next" : "border-vector-line opacity-60"}`}>
                      <span className="achievement-level-marker hud-chip">
                        {unlocked ? <PixelCheck size="small" /> : selected.tiers.length === 1 ? "◎" : ordinal(index)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="hud text-sm leading-relaxed text-neon sm:text-base">
                          {t("ach.reach", {
                            v: formatAchievementValue(tier),
                            unit: unitLabel(selected.unit, locale),
                          })}
                        </p>
                        {selected.tiers.length > 1 && (
                          <p className="hud-chip mt-2 text-vector-mid">{t("ach.level", { o: ordinal(index) })}</p>
                        )}
                      </div>
                      <span className="achievement-level-status">{unlocked ? t("ach.unlocked") : next ? `${formatAchievementValue(selected.value)} / ${formatAchievementValue(tier)}` : t("ach.locked")}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
