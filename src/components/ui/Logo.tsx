import { cn } from "@/utils/format";

/**
 * Lafeef mark: three overlapping circles (people gathering, لفيف) in coral, sun and mint
 * on a periwinkle tile. Original artwork, drawn here as inline SVG.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("h-10 w-10 shrink-0", className)}>
      <rect width="48" height="48" rx="15" fill="#7c6cf0" />
      <circle cx="17" cy="19" r="8.5" fill="#f26b6b" />
      <circle cx="31" cy="19" r="8.5" fill="#f4c142" fillOpacity="0.95" />
      <circle cx="24" cy="30" r="8.5" fill="#3fc587" fillOpacity="0.95" />
      <path d="M24 21.5a8.5 8.5 0 0 0-3.1 5.4 8.5 8.5 0 0 0 6.2 0A8.5 8.5 0 0 0 24 21.5Z" fill="#fff" fillOpacity="0.9" />
    </svg>
  );
}

/** Mark + wordmark. `tone="light"` is for use on coloured backgrounds. */
export function Logo({ tone = "dark", showArabic = true, className }: { tone?: "dark" | "light"; showArabic?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-none">
        <span className={cn("block font-display text-xl font-black tracking-tight", tone === "light" ? "text-white" : "text-ink-900")}>Lafeef</span>
        {showArabic && <span lang="ar" className={cn("mt-0.5 block text-xs font-semibold", tone === "light" ? "text-white/80" : "text-brand-600")}>لفيف</span>}
      </span>
    </span>
  );
}