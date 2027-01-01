import { cn } from "@/utils/format";

export const inputClass =
  "min-h-11 w-full rounded-control border border-line bg-raised px-3.5 py-2.5 text-base text-ink-900 placeholder:text-muted transition duration-fast hover:border-brass-400 focus:border-pine-600 focus:outline-none focus:ring-2 focus:ring-pine-600/25 disabled:bg-faint disabled:text-muted aria-[invalid=true]:border-clay-600 sm:text-sm";

/**
 * Label + control + hint/error. Wrapping in <label> keeps the association
 * without ids; `error` replaces `hint` and is announced (role="alert").
 */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink-900">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs font-semibold text-clay-700">{error}</span>}
    </label>
  );
}

/** Technical values stay LTR on RTL pages; free text follows its own script. */
const LTR_TYPES = new Set(["email", "url", "tel", "password", "number"]);

export const Input = ({ type, dir, ...p }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} type={type} dir={dir ?? (type && LTR_TYPES.has(type) ? "ltr" : "auto")} className={cn(inputClass, p.className)} />
);
export const Textarea = ({ dir, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} dir={dir ?? "auto"} className={cn(inputClass, "leading-relaxed", p.className)} />
);
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cn(inputClass, "pe-9", p.className)} />
);

export function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-control border border-clay-200 bg-clay-50 px-3.5 py-2.5 text-sm font-semibold text-clay-700">{message}</p>
  ) : null;
}
