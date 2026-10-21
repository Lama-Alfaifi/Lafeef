import { ACCENTS, accentNameFor, type AccentName } from "@/utils/accent";
import { cn } from "@/utils/format";

/** White rounded card; pass `tone` for a pastel-tinted variant. */
export function Card({ className, tone, ...rest }: React.HTMLAttributes<HTMLDivElement> & { tone?: AccentName }) {
  return <div {...rest} className={cn("rounded-2xl border border-white/80 p-5 shadow-card", tone ? ACCENTS[tone].faintBg : "bg-white", className)} />;
}

/**
 * Headline number. Each label gets its own pastel colour (stable per label) unless `tone` is given,
 * so a row of stats reads as a colourful set rather than identical white boxes.
 */
export function StatCard({ label, value, hint, tone, icon }: { label: string; value: React.ReactNode; hint?: string; tone?: AccentName; icon?: React.ReactNode }) {
  const a = ACCENTS[tone ?? accentNameFor(label)];
  return (
    <div className={cn("lift relative overflow-hidden rounded-2xl border border-white/80 p-5 shadow-card", a.softBg)}>
      <span aria-hidden="true" className="pointer-events-none absolute -end-6 -top-6 h-24 w-24 rounded-full bg-white/45" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-8 end-6 h-16 w-16 rounded-full bg-white/30" />
      <div className="relative flex items-start justify-between gap-2">
        <p className={cn("break-words text-sm font-semibold", a.text)}>{label}</p>
        {icon && <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80", a.text)}>{icon}</span>}
      </div>
      <p className="relative mt-1.5 break-words font-display text-3xl font-black text-ink-900">{value}</p>
      {hint && <p className="relative mt-1 break-words text-xs text-ink-700">{hint}</p>}
    </div>
  );
}