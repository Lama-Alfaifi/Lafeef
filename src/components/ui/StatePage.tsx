import { cn } from "@/utils/format";

/** Full-area message for not-found, unauthorized, verification and fatal-error screens. */
export function StatePage({ icon, title, description, actions, tone = "neutral" }: { icon: React.ReactNode; title: string; description?: string; actions?: React.ReactNode; tone?: "neutral" | "danger" }) {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-arch border border-line bg-surface px-6 py-10 text-center shadow-card sm:px-10">
        <div className={cn("mx-auto mb-5 flex h-16 w-14 items-center justify-center rounded-t-full rounded-b-control border [&>svg]:h-7 [&>svg]:w-7", tone === "danger" ? "border-clay-200 bg-clay-100 text-clay-700" : "border-brass-200 bg-brass-100 text-brass-700")}>{icon}</div>
        <h1 className="text-2xl font-bold text-ink-900">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>}
        {actions && <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div>}
      </div>
    </main>
  );
}
