import { cn } from "@/utils/format";

/**
 * Search + filter row repeated across list pages. Children are the controls
 * (SearchInput first, then Selects); they stack at 360px and share a row
 * from sm up. `label` names the group for assistive tech.
 */
export function FilterBar({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="search" aria-label={label} className={cn("mb-4 flex flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card sm:flex-row sm:flex-wrap sm:items-center [&>*]:min-w-0 sm:[&>*:first-child]:flex-1", className)}>
      {children}
    </div>
  );
}
