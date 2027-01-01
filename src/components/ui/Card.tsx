import { ACCENTS, type AccentName } from "@/utils/accent";
import { cn } from "@/utils/format";

/**
 * Ledger card: warm surface, hairline border, offset rule shadow.
 * `tone` tints the surface with an accent; omit for the default surface.
 * Extra props spread onto the div (id, aria-*, onClick...).
 */
export function Card({ className, tone, ...rest }: React.HTMLAttributes<HTMLDivElement> & { tone?: AccentName }) {
  return (
    <div
      {...rest}
      className={cn("rounded-card border border-line p-5 shadow-card", tone ? ACCENTS[tone].faintBg : "bg-surface", className)}
    />
  );
}

/**
 * Headline number with a brass index rule. `tone` only colours the rule/icon
 * chip; the value itself is always ink so colour never carries meaning alone.
 */
export function StatCard({ label, value, hint, tone, icon }: { label: string; value: React.ReactNode; hint?: string; tone?: AccentName; icon?: React.ReactNode }) {
  const a = tone ? ACCENTS[tone] : null;
  return (
    <div className="relative overflow-hidden rounded-card border border-line bg-surface p-5 shadow-card">
      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-1", a ? a.solidBg : "bg-brass-400")} />
      <div className="flex items-start justify-between gap-2 ps-2">
        <p className="break-words text-sm font-semibold text-muted">{label}</p>
        {icon && <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-control", a ? cn(a.softBg, a.text) : "bg-brass-100 text-brass-700")}>{icon}</span>}
      </div>
      <p className="mt-1 break-words ps-2 font-display text-3xl font-bold tabular-nums text-ink-900">{value}</p>
      {hint && <p className="mt-1 break-words ps-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Responsive grid for StatCards; 2-up even at 360px, never 1 cramped column. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4", className)}>{children}</div>;
}
