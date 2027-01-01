import { ACCENTS, type AccentName } from "@/utils/accent";
import { cn } from "@/utils/format";

/**
 * Plain surface for content that genuinely needs a boundary (a form, a
 * pass, a grouped record). Most sections sit directly on the page
 * instead — see SectionCard. `tone` tints the surface; omit by default.
 */
export function Card({ className, tone, ...rest }: React.HTMLAttributes<HTMLDivElement> & { tone?: AccentName }) {
  return (
    <div
      {...rest}
      className={cn("rounded-card border border-line p-5", tone ? ACCENTS[tone].faintBg : "bg-surface", className)}
    />
  );
}

/**
 * One figure in a row of figures: label, value and hint read together,
 * marked by a single top rule. No box and no icon chip; `tone` only
 * colours the rule, so colour never carries the meaning alone.
 */
export function StatCard({ label, value, hint, tone, visual }: { label: string; value: React.ReactNode; hint?: string; tone?: AccentName; icon?: React.ReactNode; visual?: React.ReactNode }) {
  const a = tone ? ACCENTS[tone] : null;
  return (
    <div className={cn("border-t-2 pt-3", a ? a.border : "border-ink-900")}>
      <p className="break-words text-sm text-muted">{label}</p>
      <p className="mt-1 break-words font-display text-4xl font-semibold leading-none tabular-nums text-ink-900"><bdi>{value}</bdi></p>
      {hint && <p dir="auto" className="mt-1.5 break-words text-xs leading-relaxed text-muted [unicode-bidi:plaintext]">{hint}</p>}
      {visual && <div className="mt-3">{visual}</div>}
    </div>
  );
}

/** Row of figures; two across on phones, four on wide screens. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4", className)}>{children}</div>;
}
