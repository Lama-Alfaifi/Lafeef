import { cn } from "@/utils/format";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "ink";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-soft hover:bg-brand-700 hover:shadow-glow focus-visible:ring-brand-500",
  ink: "bg-ink-900 text-white shadow-soft hover:bg-ink-700 focus-visible:ring-ink-700",
  secondary: "bg-white text-ink-800 ring-1 ring-brand-200 hover:bg-brand-50 hover:ring-brand-300 focus-visible:ring-brand-500",
  danger: "bg-coral-600 text-white shadow-soft hover:bg-coral-700 focus-visible:ring-coral-500",
  ghost: "text-ink-700 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-brand-500",
};
const sizes: Record<Size, string> = { sm: "px-3.5 py-1.5 text-sm", md: "px-5 py-2.5 text-sm", lg: "px-7 py-3.5 text-base" };

/** Class string for links that should look like buttons (use on <Link>/<a>). */
export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition duration-200 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
    variants[variant],
    sizes[size],
    extra,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({ variant = "primary", size = "md", loading, disabled, className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(buttonClass(variant, size), "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100", className)}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}