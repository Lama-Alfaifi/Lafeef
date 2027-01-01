import type { Config } from "tailwindcss";

/**
 * Lafeef design system ("semester table"). See docs/design-system.md.
 * Semantic colours resolve through CSS variables (globals.css).
 * `pine` = slate action scale, `brass` = brick accent scale (stable names).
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
        canvas: v("canvas"), surface: v("surface"), raised: v("raised"),
        line: v("line"), muted: v("muted"), faint: v("faint"),
        pine: scale("pine"), brass: scale("brass"), clay: scale("clay"),
        mint: scale("mint"), sky: scale("sky"), blush: scale("blush"),
        peach: scale("peach"),
        ink: { 700: v("muted"), 800: v("ink-800"), 900: v("ink-900") },
      },
      fontFamily: {
        // UI voice: Plex Sans Arabic (its Latin is Plex Sans, one voice).
        sans: ["var(--font-arabic)", "system-ui", "sans-serif"],
        // Display voice: Markazi Text, an Arabic+Latin serif pair.
        display: ["var(--font-display)", "var(--font-arabic)", "Georgia", "serif"],
      },
      fontSize: {
        // Context line, not a tracked label. Markazi sets small, so
        // display sizes run larger than a sans scale would.
        eyebrow: ["0.875rem", { lineHeight: "1.5", fontWeight: "500" }],
        "display-sm": ["2rem", { lineHeight: "1.3", fontWeight: "600" }],
        "display-md": ["2.625rem", { lineHeight: "1.25", fontWeight: "600" }],
        "display-lg": ["3.5rem", { lineHeight: "1.2", fontWeight: "600" }],
        "display-xl": ["4.5rem", { lineHeight: "1.15", fontWeight: "600" }],
      },
      spacing: { page: "1.5rem", section: "3rem", gutter: "1rem" },
      borderRadius: {
        control: "0.25rem", card: "0.375rem", panel: "0.5rem",
        arch: "0.375rem",
        "2xl": "0.5rem",
      },
      boxShadow: {
        // Flat system: separation comes from space and hairlines.
        // Only floating layers (menus, dialogs, toasts) cast a shadow.
        card: "none",
        ledger: "none",
        pop: "0 16px 40px -16px rgb(31 35 40 / 0.35)",
        soft: "none",
        glow: "none",
        pill: "none",
        lift: "none",
      },
      transitionDuration: { fast: "120ms", base: "180ms", slow: "260ms" },
      transitionTimingFunction: { ledger: "cubic-bezier(.22,.8,.28,1)" },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        rise: { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        pop: { "0%": { transform: "scale(.99)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "slide-up": "slide-up 200ms cubic-bezier(.22,.8,.28,1)",
        rise: "rise 360ms cubic-bezier(.22,.8,.28,1) both",
        pop: "pop 160ms cubic-bezier(.22,.8,.28,1) both",
      },
      maxWidth: { shell: "74rem", reading: "42rem" },
    },
  },
  plugins: [],
};
export default config;
