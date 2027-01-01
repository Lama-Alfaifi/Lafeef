import { cn } from "@/utils/format";

/**
 * Lafeef mark: three figures gathered under one arch (لفيف = a gathering).
 * Original inline SVG; colours come from the design tokens.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("h-10 w-10 shrink-0", className)}>
      <path d="M6 44V24C6 13 14 4 24 4s18 9 18 20v20Z" fill="#0c2e2b" />
      <path d="M11 44V25c0-8.3 5.8-15 13-15s13 6.7 13 15v19Z" fill="none" stroke="#e8c87a" strokeWidth="1.6" />
      <circle cx="17" cy="26" r="4.6" fill="#c24a2c" />
      <circle cx="31" cy="26" r="4.6" fill="#348d54" />
      <circle cx="24" cy="20" r="4.6" fill="#e8c87a" />
      <path d="M13 44c1-6 5-9 11-9s10 3 11 9Z" fill="#f6f1e7" />
    </svg>
  );
}

/** Mark + wordmark. `tone="light"` is for use on dark backgrounds. */
export function Logo({ tone = "dark", showArabic = true, className }: { tone?: "dark" | "light"; showArabic?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-none">
        <span className={cn("block font-display text-xl font-bold tracking-tight", tone === "light" ? "text-canvas" : "text-ink-900")}>Lafeef</span>
        {showArabic && <span lang="ar" className={cn("mt-0.5 block text-xs font-semibold", tone === "light" ? "text-brass-200" : "text-brass-700")}>لفيف</span>}
      </span>
    </span>
  );
}
