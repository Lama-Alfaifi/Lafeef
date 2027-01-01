import { cn } from "@/utils/format";

/**
 * Search + filter row repeated across list pages. Children are the controls
 * (SearchInput first, then Selects); they stack at 360px and share a row
 * from sm up. `label` names the group for assistive tech.
 */
export function FilterBar({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="search" aria-label={label} className={cn("mb-5 grid grid-cols-2 gap-2.5 sm:flex sm:flex-row sm:flex-wrap sm:items-center [&>*]:min-w-0 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:flex-1", className)}>
      {children}
    </div>
  );
}
