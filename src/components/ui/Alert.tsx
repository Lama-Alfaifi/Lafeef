import { cn } from "@/utils/format";
import { AlertIcon, CheckIcon, InfoIcon } from "./Icon";

const TONES = {
  info: { box: "border-pine-200 bg-pine-50 text-ink-900", chip: "bg-pine-100 text-pine-700", icon: InfoIcon },
  success: { box: "border-mint-200 bg-mint-50 text-ink-900", chip: "bg-mint-100 text-mint-700", icon: CheckIcon },
  warning: { box: "border-brass-200 bg-brass-50 text-ink-900", chip: "bg-brass-100 text-brass-700", icon: AlertIcon },
  danger: { box: "border-clay-200 bg-clay-50 text-ink-900", chip: "bg-clay-100 text-clay-700", icon: AlertIcon },
} as const;
export type AlertTone = keyof typeof TONES;

/** Inline message with icon + text. Warning/danger announce immediately. */
export function Alert({ tone = "info", title, children, action, className }: { tone?: AlertTone; title?: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  const { box, chip, icon: Icon } = TONES[tone];
  return (
    <div role={tone === "danger" || tone === "warning" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-card border p-4 text-sm leading-relaxed", box, className)}>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-control", chip)}><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
