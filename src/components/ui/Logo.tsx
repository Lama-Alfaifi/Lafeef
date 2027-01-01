import { cn } from "@/utils/format";

/**
 * Lafeef mark: three figures standing at one shared table line
 * (لفيف = a gathering). Original inline SVG in slate and brick.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("h-10 w-10 shrink-0", className)}>
      <circle cx="13" cy="15" r="4" fill="#2f3e50" />
      <circle cx="24" cy="11" r="4" fill="#8a3527" />
      <circle cx="35" cy="15" r="4" fill="#2f3e50" />
      <path d="M13 22v13M24 18v17M35 22v13" stroke="#2f3e50" strokeWidth="3" strokeLinecap="square" />
      <path d="M6 40h36" stroke="#8a3527" strokeWidth="2.5" />
    </svg>
  );
}

/** Mark + wordmark. `tone="light"` is for use on dark backgrounds. */
export function Logo({ tone = "dark", showArabic = true, className }: { tone?: "dark" | "light"; showArabic?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-none">
        <span className={cn("block font-display text-2xl font-semibold", tone === "light" ? "text-canvas" : "text-ink-900")}>Lafeef</span>
        {showArabic && <span lang="ar" className={cn("mt-0.5 block font-display text-base font-medium leading-none", tone === "light" ? "text-brass-200" : "text-brass-700")}>لفيف</span>}
      </span>
    </span>
  );
}
