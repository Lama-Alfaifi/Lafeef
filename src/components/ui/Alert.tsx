import { cn } from "@/utils/format";
import { AlertIcon, CheckIcon, InfoIcon } from "./Icon";

const TONES = {
  info: { box: "border-brand-200 bg-brand-50 text-brand-900", icon: InfoIcon },
  success: { box: "border-mint-200 bg-mint-50 text-ink-900", icon: CheckIcon },
  warning: { box: "border-sun-200 bg-sun-50 text-ink-900", icon: AlertIcon },
  danger: { box: "border-coral-200 bg-coral-50 text-ink-900", icon: AlertIcon },
} as const;
export type AlertTone = keyof typeof TONES;

/** Inline message. Warnings/errors are announced immediately (role="alert"); info/success politely. */
export function Alert({ tone = "info", title, children, action, className }: { tone?: AlertTone; title?: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  const { box, icon: Icon } = TONES[tone];
  return (
    <div role={tone === "danger" || tone === "warning" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-2xl border p-4 text-sm", box, className)}>
      <Icon className="mt-0.5" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && "mt-0.5 opacity-90")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}