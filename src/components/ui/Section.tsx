import { cn } from "@/utils/format";

/**
 * Titled page section with ledger double-rule heading.
 * `actions` render at the inline end; `id` also labels the section for AT.
 * Phase 6B: use for president/admin panels instead of ad-hoc <h2>+Card.
 */
export function SectionCard({
  title, description, actions, id, className, children,
}: {
  title: string; description?: string; actions?: React.ReactNode;
  id?: string; className?: string; children: React.ReactNode;
}) {
  const headingId = id ? `${id}-h` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("rounded-card border border-line bg-surface p-5 shadow-card sm:p-6", className)}>
      <div className="ledger-rule mb-4 flex flex-wrap items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h2 id={headingId} className="break-words text-lg font-bold text-ink-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Bare section heading (no card) for lists/grids that provide their own surfaces. */
export function SectionHeading({ title, description, actions, id }: { title: string; description?: string; actions?: React.ReactNode; id?: string }) {
  return (
    <div className="ledger-rule mb-4 flex flex-wrap items-end justify-between gap-3 pb-2">
      <div className="min-w-0">
        <h2 id={id} className="break-words text-xl font-bold text-ink-900">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
