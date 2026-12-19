export type MatchPairStyle = {
  card: string;
  badge: string;
};

/**
 * Distinct, high-contrast color schemes used to visually link paired left/right
 * items in Matching quiz questions across both light and dark modes.
 * Ordered to jump ~100°–180° around the hue wheel between consecutive pairs.
 */
export const MATCH_PAIR_STYLES: MatchPairStyle[] = [
  {
    // 1: Blue (~220°)
    card: "border-blue-500 bg-blue-50 text-blue-950 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-100",
    badge: "bg-blue-600 text-white dark:bg-blue-400 dark:text-slate-950",
  },
  {
    // 2: Amber / Gold (~40°) — Δ180° from Blue
    card: "border-amber-500 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-100",
    badge: "bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950",
  },
  {
    // 3: Emerald / Green (~150°) — Δ110° from Amber
    card: "border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-100",
    badge: "bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950",
  },
  {
    // 4: Rose / Red (~350°) — Δ160° from Emerald
    card: "border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-100",
    badge: "bg-rose-600 text-white dark:bg-rose-400 dark:text-slate-950",
  },
  {
    // 5: Cyan (~190°) — Δ160° from Rose
    card: "border-cyan-500 bg-cyan-50 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-100",
    badge: "bg-cyan-600 text-white dark:bg-cyan-400 dark:text-slate-950",
  },
  {
    // 6: Orange (~25°) — Δ165° from Cyan
    card: "border-orange-500 bg-orange-50 text-orange-950 dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-100",
    badge: "bg-orange-600 text-white dark:bg-orange-400 dark:text-slate-950",
  },
  {
    // 7: Purple (~275°) — Δ110° from Orange
    card: "border-purple-500 bg-purple-50 text-purple-950 dark:border-purple-400 dark:bg-purple-500/20 dark:text-purple-100",
    badge: "bg-purple-600 text-white dark:bg-purple-400 dark:text-slate-950",
  },
  {
    // 8: Lime (~85°) — Δ170° from Purple
    card: "border-lime-500 bg-lime-50 text-lime-950 dark:border-lime-400 dark:bg-lime-500/20 dark:text-lime-100",
    badge: "bg-lime-600 text-white dark:bg-lime-400 dark:text-slate-950",
  },
  {
    // 9: Pink (~330°) — Δ115° from Lime
    card: "border-pink-500 bg-pink-50 text-pink-950 dark:border-pink-400 dark:bg-pink-500/20 dark:text-pink-100",
    badge: "bg-pink-600 text-white dark:bg-pink-400 dark:text-slate-950",
  },
  {
    // 10: Indigo (~235°) — Δ95° from Pink
    card: "border-indigo-500 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-100",
    badge: "bg-indigo-600 text-white dark:bg-indigo-400 dark:text-slate-950",
  },
];

export function getMatchPairStyle(pairIndex: number): MatchPairStyle {
  return MATCH_PAIR_STYLES[pairIndex % MATCH_PAIR_STYLES.length];
}
