/**
 * Accent palette shared by clubs, categories, events, stats and achievements.
 * Class names are written out in full so Tailwind can see them.
 */
export const ACCENTS = {
  violet: { softBg: "bg-pine-100", faintBg: "bg-pine-50", solidBg: "bg-pine-500", text: "text-pine-700", ring: "ring-pine-200", border: "border-pine-200", dot: "bg-pine-400", hex: "#17665e" },
  sun: { softBg: "bg-brass-100", faintBg: "bg-brass-50", solidBg: "bg-brass-400", text: "text-brass-700", ring: "ring-brass-200", border: "border-brass-200", dot: "bg-brass-400", hex: "#b07c1c" },
  coral: { softBg: "bg-clay-100", faintBg: "bg-clay-50", solidBg: "bg-clay-500", text: "text-clay-700", ring: "ring-clay-200", border: "border-clay-200", dot: "bg-clay-400", hex: "#c24a2c" },
  mint: { softBg: "bg-mint-100", faintBg: "bg-mint-50", solidBg: "bg-mint-500", text: "text-mint-700", ring: "ring-mint-200", border: "border-mint-200", dot: "bg-mint-400", hex: "#348d54" },
  sky: { softBg: "bg-sky-100", faintBg: "bg-sky-50", solidBg: "bg-sky-500", text: "text-sky-700", ring: "ring-sky-200", border: "border-sky-200", dot: "bg-sky-400", hex: "#3e719a" },
  blush: { softBg: "bg-blush-100", faintBg: "bg-blush-50", solidBg: "bg-blush-500", text: "text-blush-700", ring: "ring-blush-200", border: "border-blush-200", dot: "bg-blush-400", hex: "#9e4878" },
  peach: { softBg: "bg-peach-100", faintBg: "bg-peach-50", solidBg: "bg-peach-500", text: "text-peach-700", ring: "ring-peach-200", border: "border-peach-200", dot: "bg-peach-400", hex: "#ca6634" },
} as const;

export type AccentName = keyof typeof ACCENTS;
export type Accent = (typeof ACCENTS)[AccentName];

export const ACCENT_ORDER: readonly AccentName[] = ["violet", "sun", "coral", "mint", "sky", "blush", "peach"];

/** Chart colours (new palette) in the same order, so a chart series matches the cards around it. */
export const CHART_COLORS: readonly string[] = ["#17665e", "#348d54", "#b07c1c", "#c24a2c", "#3e719a", "#9e4878", "#ca6634"];

/** Stable string hash (same input → same colour on every render and every device). */
export function hashString(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** A club, category or label always gets the same accent. */
export function accentNameFor(key: string): AccentName {
  return ACCENT_ORDER[hashString(key) % ACCENT_ORDER.length]!;
}

export function accentFor(key: string): Accent {
  return ACCENTS[accentNameFor(key)];
}