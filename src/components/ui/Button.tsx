import { cn } from "@/utils/format";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "ink";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-pine-800 text-white hover:bg-pine-900",
  ink: "bg-ink-900 text-canvas hover:bg-pine-900",
  secondary: "bg-transparent text-ink-900 ring-1 ring-inset ring-line hover:bg-faint",
  danger: "bg-clay-700 text-white hover:bg-clay-800",
  ghost: "text-pine-800 underline-offset-4 hover:bg-faint hover:underline",
};
// Minimum 44px touch height at md/lg; sm is for dense rows only.
const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3.5 py-1.5 text-sm",
  md: "min-h-11 px-5 py-2.5 text-sm",
  lg: "min-h-12 px-7 py-3 text-base",
};

/** Class string for links that should look like buttons (use on <Link>/<a>). */
export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition duration-fast ease-ledger active:translate-y-px",
    variants[variant], sizes[size], extra,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
}

export function Button({ variant = "primary", size = "md", loading, disabled, className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClass(variant, size), "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0", className)}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {children}
    </button>
  );
}
