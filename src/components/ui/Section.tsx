
/**
 * Titled page section. Content sits on the page, not in a box: a serif
 * heading, an optional explanation, and space do the separating.
 * `actions` render at the inline end; `id` also labels the section.
 */
export function SectionCard({
  title, description, actions, id, className, children,
}: {
  title: string; description?: string; actions?: React.ReactNode;
  id?: string; className?: string; children: React.ReactNode;
}) {
  const headingId = id ? `${id}-h` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={className ? `min-w-0 ${className}` : "min-w-0"}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <div className="min-w-0">
          <h2 id={headingId} className="break-words font-display text-2xl font-semibold leading-snug text-ink-900">{title}</h2>
          {description && <p className="mt-1 max-w-reading text-sm leading-relaxed text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Section heading for lists and grids that provide their own structure. */
export function SectionHeading({ title, description, actions, id }: { title: string; description?: string; actions?: React.ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
      <div className="min-w-0">
        <h2 id={id} className="break-words font-display text-2xl font-semibold leading-snug text-ink-900">{title}</h2>
        {description && <p className="mt-1 max-w-reading text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
