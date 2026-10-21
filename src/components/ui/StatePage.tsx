import { cn } from "@/utils/format";

/** Full-area message for not-found, unauthorized and fatal-error screens. */
export function StatePage({ icon, title, description, actions, tone = "neutral" }: { icon: React.ReactNode; title: string; description?: string; actions?: React.ReactNode; tone?: "neutral" | "danger" }) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-6 py-16">
      <div className="max-w-md text-center">
        <div className={cn("mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl [&>svg]:h-7 [&>svg]:w-7", tone === "danger" ? "bg-coral-50 text-coral-700" : "bg-brand-50 text-brand-600")}>{icon}</div>
        <h1 className="text-2xl font-semibold text-ink-900">{title}</h1>
        {description && <p className="mt-2 text-sm text-ink-700">{description}</p>}
        {actions && <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div>}
      </div>
    </main>
  );
}
