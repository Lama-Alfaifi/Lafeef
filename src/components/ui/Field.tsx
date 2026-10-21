import { cn } from "@/utils/format";

export const inputClass =
  "w-full rounded-xl border-2 border-brand-100 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-mist-100 aria-[invalid=true]:border-coral-500";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink-800">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs font-medium text-coral-700">{error}</span>}
    </label>
  );
}

/** Technical values (email, URL, phone, password) stay left-to-right even on an RTL page; free text follows its own script. */
const LTR_TYPES = new Set(["email", "url", "tel", "password", "number"]);

export const Input = ({ type, dir, ...p }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} type={type} dir={dir ?? (type && LTR_TYPES.has(type) ? "ltr" : "auto")} className={cn(inputClass, p.className)} />
);
export const Textarea = ({ dir, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} dir={dir ?? "auto"} className={cn(inputClass, p.className)} />
);
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(inputClass, p.className)} />;

export function FormError({ message }: { message: string | null }) {
  return message ? <p role="alert" className="rounded-xl bg-coral-100 px-3.5 py-2.5 text-sm font-medium text-coral-700">{message}</p> : null;
}