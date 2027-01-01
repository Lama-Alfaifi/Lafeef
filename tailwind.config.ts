import type { Config } from "tailwindcss";

/**
 * Lafeef design system ("campus ledger"), Phase 6A. See docs/design-system.md.
 * Semantic colours resolve through CSS variables (globals.css) so a future
 * dark theme only redefines variables; no dark toggle exists yet.
 * Phase 6B removed the legacy palette aliases; only semantic tokens and the
 * documented category-accent scales (mint/sky/blush/peach) remain.
 * Use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start) for RTL.
 */
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name: string) =>
  Object.fromEntries([50,100,200,300,400,500,600,700,800,900].map((s) => [s, v(`${name}-${s}`)]));

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Semantic tokens: prefer these in new code.
        canvas: v("canvas"), surface: v("surface"), raised: v("raised"),
        line: v("line"), muted: v("muted"), faint: v("faint"),
        pine: scale("pine"), brass: scale("brass"), clay: scale("clay"),
        // Category/status accent scales (AA pairs tested; never colour-only).
        mint: scale("mint"), sky: scale("sky"), blush: scale("blush"),
        peach: scale("peach"),
        ink: { 700: v("muted"), 800: v("ink-800"), 900: v("ink-900") },
      },
      fontFamily: {
        // Arabic-first: Plex Sans Arabic carries Latin too; Jakarta is the Latin companion.
        sans: ["var(--font-arabic)", "var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-arabic)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        eyebrow: ["0.72rem", { lineHeight: "1rem", letterSpacing: "0.08em", fontWeight: "700" }],
        "display-sm": ["1.75rem", { lineHeight: "1.25", fontWeight: "700" }],
        "display-md": ["2.25rem", { lineHeight: "1.2", fontWeight: "700" }],
        "display-lg": ["3rem", { lineHeight: "1.15", fontWeight: "700" }],
        "display-xl": ["3.75rem", { lineHeight: "1.1", fontWeight: "700" }],
      },
      spacing: { page: "1.5rem", section: "2.5rem", gutter: "1rem" },
      borderRadius: {
        control: "0.625rem", card: "1rem", panel: "1.25rem",
        // Signature arch: tall rounded top corners, quiet bottom corners.
        arch: "1.75rem 1.75rem 0.75rem 0.75rem",
        "2xl": "1rem",
      },
      boxShadow: {
        card: "0 1px 2px rgb(12 46 43 / 0.06), 0 8px 24px -16px rgb(12 46 43 / 0.25)",
        ledger: "4px 4px 0 0 rgb(var(--line))",
        pop: "0 24px 48px -20px rgb(12 46 43 / 0.45)",
        soft: "0 2px 8px -2px rgb(12 46 43 / 0.25)",
        glow: "0 12px 28px -14px rgb(var(--pine-700) / 0.55)",
        pill: "0 2px 8px -2px rgb(12 46 43 / 0.3)",
        lift: "0 16px 32px -18px rgb(12 46 43 / 0.4)",
      },
      transitionDuration: { fast: "120ms", base: "200ms", slow: "320ms" },
      transitionTimingFunction: { ledger: "cubic-bezier(.22,.8,.28,1)" },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        rise: { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        pop: { "0%": { transform: "scale(.98)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "slide-up": "slide-up 220ms cubic-bezier(.22,.8,.28,1)",
        rise: "rise 420ms cubic-bezier(.22,.8,.28,1) both",
        pop: "pop 180ms cubic-bezier(.22,.8,.28,1) both",
      },
      maxWidth: { shell: "72rem", reading: "44rem" },
    },
  },
  plugins: [],
};
export default config;
