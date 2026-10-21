import type { Config } from "tailwindcss";

/**
 * Lafeef design tokens, sampled from the supplied reference screens:
 *  - SkillSet: lavender canvas, periwinkle-violet hero, violet / mustard / coral course cards.
 *  - weihu: cream canvas, pastel columns and cards (peach, mint, sky, rose, lilac, sand), near-black pill button.
 *
 * Every accent has a pastel `100` fill (card backgrounds), a `200` edge, a saturated `500` (fills, bars, dots)
 * and a dark `700` for readable text on the pastel.
 * Spacing/direction: use logical utilities (ms-, me-, ps-, pe-, start-, end-, text-start).
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#f2f0fe", 100: "#e5e2fc", 200: "#cdc7f9", 300: "#b3aaf6", 400: "#9689f3", 500: "#7c6cf0", 600: "#6d5fd4", 700: "#5a4eae", 800: "#4a4190", 900: "#3a3372" },
        coral: { 50: "#fef0f0", 100: "#fce1e1", 200: "#fac7c7", 300: "#f7a9a9", 400: "#f58989", 500: "#f26b6b", 600: "#d4474c", 700: "#a8333a", 800: "#733845", 900: "#522b3b" },
        sun: { 50: "#fef9ec", 100: "#fdf3d9", 200: "#fbe7b7", 300: "#f9db91", 400: "#f6cd68", 500: "#f4c142", 600: "#d5a83e", 700: "#745d33", 800: "#53432f", 900: "#31292b" },
        mint: { 50: "#ecf9f3", 100: "#d9f3e7", 200: "#b6e9d1", 300: "#90ddb9", 400: "#65d19f", 500: "#3fc587", 600: "#39ac7a", 700: "#296a57", 800: "#234f48", 900: "#1c343a" },
        sky: { 50: "#edf5fd", 100: "#dcebfb", 200: "#bcd9f7", 300: "#99c5f3", 400: "#72afee", 500: "#4f9bea", 600: "#4788cf", 700: "#345d93", 800: "#2c4976", 900: "#233458" },
        blush: { 50: "#fdf0f6", 100: "#fbe1ee", 200: "#f8c7de", 300: "#f4a9cd", 400: "#f089b9", 500: "#ec6ba8", 600: "#ce5f96", 700: "#8b436e", 800: "#6a365b", 900: "#4a2848" },
        peach: { 50: "#fff5ed", 100: "#ffebdb", 200: "#ffd9bb", 300: "#ffc498", 400: "#ffae71", 500: "#ff9a4d", 600: "#de8748", 700: "#87553a", 800: "#644035", 900: "#412c2f" },
        cream: { 50: "#fffdfb", 100: "#fcfaf8", 200: "#f6f1ec" },
        mist: { 100: "#f6f5fa", 200: "#ecebf5" },
        ink: { 700: "#4a4863", 800: "#2c2a45", 900: "#1b1a2e" },
        lilac: { 50: "#f9f0fc", 100: "#f1e1f7", 200: "#e2c3ee", 500: "#b46fd8", 700: "#7a3a9b" },
        peri: { 50: "#eceffb", 100: "#d7ddf5", 200: "#bcc6ee", 500: "#6f7fd9", 700: "#3a4796" },
      },
      fontFamily: {
        // Latin first, Arabic fallback, then system fonts (set by next/font in app/layout.tsx).
        sans: ["var(--font-sans)", "var(--font-arabic)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "var(--font-arabic)", "system-ui", "sans-serif"],
      },
      borderRadius: { "2xl": "1.25rem", "3xl": "1.75rem" },
      boxShadow: {
        soft: "0 6px 14px -6px rgb(27 26 46 / 0.35)",
        glow: "0 10px 24px -8px rgb(124 108 240 / 0.65)",
        card: "0 1px 0 rgb(255 255 255 / 0.9) inset, 0 6px 20px -8px rgb(91 75 214 / 0.18)",
        pop: "0 18px 40px -14px rgb(60 45 150 / 0.35)",
        pill: "0 8px 18px -8px rgb(27 26 46 / 0.55)",
        lift: "0 14px 30px -12px rgb(91 75 214 / 0.35)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        bob: { "0%,100%": { transform: "translateY(0) rotate(var(--r, 0deg))" }, "50%": { transform: "translateY(-8px) rotate(var(--r, 0deg))" } },
        pop: { "0%": { transform: "scale(.92)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "slide-up": "slide-up 200ms ease-out",
        bob: "bob 6s ease-in-out infinite",
        pop: "pop 260ms cubic-bezier(.2,.9,.3,1.3) both",
      },
    },
  },
  plugins: [],
};

export default config;