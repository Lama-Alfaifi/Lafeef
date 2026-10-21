/**
 * Accent palette shared by clubs, categories, events, stats and achievements.
 * Class names are written out in full so Tailwind can see them.
 */
export const ACCENTS = {
  violet: { softBg: "bg-brand-100", faintBg: "bg-brand-50", solidBg: "bg-brand-500", text: "text-brand-700", ring: "ring-brand-200", border: "border-brand-200", dot: "bg-brand-400", hex: "#7c6cf0" },
  sun: { softBg: "bg-sun-100", faintBg: "bg-sun-50", solidBg: "bg-sun-400", text: "text-sun-700", ring: "ring-sun-200", border: "border-sun-200", dot: "bg-sun-400", hex: "#f4c142" },
  coral: { softBg: "bg-coral-100", faintBg: "bg-coral-50", solidBg: "bg-coral-500", text: "text-coral-700", ring: "ring-coral-200", border: "border-coral-200", dot: "bg-coral-400", hex: "#f26b6b" },
  mint: { softBg: "bg-mint-100", faintBg: "bg-mint-50", solidBg: "bg-mint-500", text: "text-mint-700", ring: "ring-mint-200", border: "border-mint-200", dot: "bg-mint-400", hex: "#3fc587" },
  sky: { softBg: "bg-sky-100", faintBg: "bg-sky-50", solidBg: "bg-sky-500", text: "text-sky-700", ring: "ring-sky-200", border: "border-sky-200", dot: "bg-sky-400", hex: "#4f9bea" },
  blush: { softBg: "bg-blush-100", faintBg: "bg-blush-50", solidBg: "bg-blush-500", text: "text-blush-700", ring: "ring-blush-200", border: "border-blush-200", dot: "bg-blush-400", hex: "#ec6ba8" },
  peach: { softBg: "bg-peach-100", faintBg: "bg-peach-50", solidBg: "bg-peach-500", text: "text-peach-700", ring: "ring-peach-200", border: "border-peach-200", dot: "bg-peach-400", hex: "#ff9a4d" },
} as const;

export type AccentName = keyof typeof ACCENTS;
export type Accent = (typeof ACCENTS)[AccentName];

export const ACCENT_ORDER: readonly AccentName[] = ["violet", "sun", "coral", "mint", "sky", "blush", "peach"];

/** Chart colours in the same order, so a chart series matches the cards around it. */
export const CHART_COLORS: readonly string[] = ["#7c6cf0", "#3fc587", "#f4c142", "#f26b6b", "#4f9bea", "#ec6ba8", "#ff9a4d"];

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