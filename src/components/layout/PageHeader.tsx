import { cn } from "@/utils/format";

/**
 * Page title block: context line, serif title, description, actions.
 * `eyebrow` is plain context (already translated); the h1 carries meaning.
 */
export function PageHeader({ title, description, actions, eyebrow, className }: {
  title: string; description?: string; actions?: React.ReactNode; eyebrow?: string; className?: string;
}) {
  return (
    <div className={cn("mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 dir="auto" className="break-words text-display-sm text-ink-900 sm:text-display-md">{title}</h1>
        {description && <p className="mt-2 max-w-reading text-base leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
