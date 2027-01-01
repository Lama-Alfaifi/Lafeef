import { cn } from "@/utils/format";

/**
 * Page title block: optional eyebrow, display title, description, actions.
 * The double rule ties every screen to the ledger motif. `eyebrow` is
 * decorative context (already translated); the h1 carries the meaning.
 */
export function PageHeader({ title, description, actions, eyebrow, className }: {
  title: string; description?: string; actions?: React.ReactNode; eyebrow?: string; className?: string;
}) {
  return (
    <div className={cn("ledger-rule mb-6 flex flex-col gap-3 pb-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 dir="auto" className="break-words text-display-sm text-ink-900 sm:text-display-md">{title}</h1>
        {description && <p className="mt-1.5 max-w-reading text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
