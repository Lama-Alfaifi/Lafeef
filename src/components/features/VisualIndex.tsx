import { accentFor, hashString } from "@/utils/accent";
import { cn, initials } from "@/utils/format";

/**
 * Shared visual index for the semester table: identity marks, evidence
 * scales and formal state artwork. Every mark is deterministic from real
 * names/data and decorative unless a label is supplied.
 */

const MOTIF_FILLS = ["#2f3e50", "#8a3527", "#4a6b4f", "#526c84", "#b27a2a"];

/** Small timetable motif: five day columns, blocks placed by a stable hash. */
export function CategoryMotif({ seed, className }: { seed: string; className?: string }) {
  const h = hashString(seed || "lafeef");
  return (
    <svg viewBox="0 0 72 36" preserveAspectRatio="none" aria-hidden="true" className={cn("h-9 w-[4.5rem] shrink-0", className)}>
      <rect x="1" y="1" width="70" height="34" fill="#fff" stroke="#d6d9d4" />
      {[0, 1, 2, 3, 4].map((d) => (
        <g key={d}>
          <line x1={15 + d * 14} y1="1" x2={15 + d * 14} y2="35" stroke="#e3e6e1" />
          <circle cx={8 + d * 14} cy="7" r="1.8" fill={d === h % 5 ? "#8a3527" : "#a9b4bf"} />
          <rect
            x={3 + d * 14}
            y={12 + ((h >> (d * 3)) % 3) * 6}
            width="10"
            height="5"
            fill={MOTIF_FILLS[(h + d) % MOTIF_FILLS.length]}
            opacity={d === h % 5 ? 1 : 0.72}
          />
        </g>
      ))}
      <line x1="1" y1="11" x2="71" y2="11" stroke="#1f2328" strokeWidth="1.4" />
    </svg>
  );
}

/** Club identity: cover/logo when supplied, otherwise initials over its timetable motif. */
export function ClubIdentityMark({
  name,
  logoUrl,
  size = "md",
  className,
}: {
  name: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const a = accentFor(name);
  const box = size === "sm" ? "h-10 w-10 text-sm" : size === "lg" ? "h-16 w-16 text-2xl" : "h-14 w-14 text-xl";
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img loading="lazy" decoding="async" src={logoUrl} alt="" className={cn("shrink-0 rounded-control object-cover ring-1 ring-line", box, className)} />
    );
  }
  return (
    <span aria-hidden="true" className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-control border-b-2 border-brass-700 font-display font-semibold", box, a.softBg, a.text, className)}>
      <span className="absolute inset-x-1 bottom-1 flex items-end gap-[3px] opacity-70">
        {[0, 1, 2, 3, 4].map((d) => (
          <span key={d} className={cn("w-1", d === hashString(name) % 5 ? "bg-brass-700" : "bg-current opacity-40")} style={{ height: 4 + ((hashString(name) >> d) % 3) * 3 }} />
        ))}
      </span>
      <span className="-translate-y-1">{initials(name)}</span>
    </span>
  );
}

/** Five-part ruled scale for a score out of five; text beside it carries the value. */
export function ScoreScale({ value, label, className }: { value: number | null | undefined; label: string; className?: string }) {
  const filled = value == null ? 0 : Math.max(0, Math.min(5, value));
  return (
    <span role="img" aria-label={label} className={cn("flex max-w-xs items-end gap-1", className)} dir="ltr">
      {[0, 1, 2, 3, 4].map((i) => {
        const part = Math.max(0, Math.min(1, filled - i));
        return (
          <span key={i} aria-hidden="true" className="relative h-3 flex-1 bg-faint">
            <span className="absolute inset-y-0 left-0 bg-pine-700" style={{ width: `${part * 100}%` }} />
            <span className="absolute -bottom-1 left-0 h-1 w-px bg-muted" />
          </span>
        );
      })}
    </span>
  );
}

/** Ten-tick evidence bar for participation/completion proportions. */
export function EvidenceTicks({ ratio, label, className }: { ratio: number | null | undefined; label: string; className?: string }) {
  const pct = ratio == null ? 0 : Math.max(0, Math.min(1, ratio));
  return (
    <span role="img" aria-label={label} className={cn("flex items-end gap-[3px]", className)} dir="ltr">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn("w-2", i / 10 < pct ? "bg-pine-700" : "bg-line")}
          style={{ height: 8 + i * 1.6 }}
        />
      ))}
    </span>
  );
}

/** Count shown as a short row of person/table ticks, capped for legibility. */
export function CountTicks({ value, label, className }: { value: number; label: string; className?: string }) {
  const shown = Math.min(Math.max(value, 0), 12);
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-end gap-[3px]", className)} dir="ltr">
      {Array.from({ length: Math.max(shown, 1) }, (_, i) => (
        <span key={i} aria-hidden="true" className={cn("w-1.5", value > 0 ? (i === shown - 1 ? "bg-brass-700" : "bg-pine-700") : "bg-line")} style={{ height: 10 + (i % 3) * 4 }} />
      ))}
    </span>
  );
}

/** Formal document seal used for reports and records. */
export function DocumentMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" aria-hidden="true" className={cn("h-16 w-16 shrink-0", className)}>
      <rect x="8" y="4" width="46" height="60" fill="#fff" stroke="#2f3e50" strokeWidth="2" />
      <line x1="16" y1="16" x2="46" y2="16" stroke="#1f2328" strokeWidth="2" />
      <line x1="16" y1="25" x2="46" y2="25" stroke="#d6d9d4" strokeWidth="3" />
      <line x1="16" y1="33" x2="40" y2="33" stroke="#d6d9d4" strokeWidth="3" />
      <line x1="16" y1="41" x2="44" y2="41" stroke="#d6d9d4" strokeWidth="3" />
      <g transform="rotate(-6 52 54)">
        <rect x="38" y="44" width="28" height="20" fill="none" stroke="#8a3527" strokeWidth="2" />
        <path d="m45 54 5 5 10-10" fill="none" stroke="#8a3527" strokeWidth="2.5" strokeLinecap="square" />
      </g>
    </svg>
  );
}

/** Original line artwork for empty/privacy/search states: a table, a record, a lock. */
export function StateArtwork({ variant = "no-data", className }: { variant?: "no-data" | "no-results" | "below-threshold" | "no-permission"; className?: string }) {
  return (
    <svg viewBox="0 0 144 72" aria-hidden="true" className={cn("h-[4.5rem] w-36", className)}>
      <rect x="18" y="8" width="108" height="38" fill="#fff" stroke="#d6d9d4" />
      {[0, 1, 2, 3].map((d) => (
        <g key={d}>
          <line x1={45 + d * 27} y1="8" x2={45 + d * 27} y2="46" stroke="#e3e6e1" />
          <circle cx={32 + d * 27} cy="16" r="2.4" fill={d === 2 ? "#8a3527" : "#a9b4bf"} />
        </g>
      ))}
      <line x1="18" y1="21" x2="126" y2="21" stroke="#1f2328" strokeWidth="1.6" />
      {variant === "no-results" ? (
        <g fill="none" stroke="#2f3e50" strokeWidth="3">
          <circle cx="72" cy="34" r="10" fill="#f5f5f1" />
          <path d="m80 42 9 9" strokeLinecap="square" />
        </g>
      ) : variant === "no-data" ? (
        <g>
          <rect x="34" y="28" width="24" height="8" fill="#d8dee4" />
          <rect x="88" y="34" width="24" height="8" fill="#ead9d2" />
        </g>
      ) : (
        <g fill="none" stroke="#2f3e50" strokeWidth="3">
          <rect x="60" y="30" width="24" height="17" fill="#f5f5f1" />
          <path d="M66 30v-4a6 6 0 0 1 12 0v4" />
          <circle cx="72" cy="38" r="2" fill="#8a3527" stroke="none" />
        </g>
      )}
      <line x1="28" y1="58" x2="116" y2="58" stroke="#8a3527" strokeWidth="3" />
      <line x1="42" y1="58" x2="42" y2="68" stroke="#2f3e50" strokeWidth="3" />
      <line x1="102" y1="58" x2="102" y2="68" stroke="#2f3e50" strokeWidth="3" />
    </svg>
  );
}
