"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/utils/format";
import { XIcon } from "./Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

const SIZES = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl" } as const;

/**
 * Accessible dialog: role="dialog" + aria-modal, labelled by its title, focus moves inside on open,
 * Tab is trapped, Esc closes, background scroll is locked and focus returns to the opener on close.
 */
export function Modal({
  open, onClose, title, description, size = "md", children,
}: { open: boolean; onClose: () => void; title: string; description?: string; size?: keyof typeof SIZES; children: React.ReactNode }) {
  const { t } = useI18n();
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    // First field of the dialog body; the close button is always the first focusable element.
    (focusables()[1] ?? focusables()[0] ?? panel)?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        panel?.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-pine-900/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn("max-h-[90dvh] w-full animate-slide-up overflow-y-auto rounded-t-panel border border-line bg-surface p-6 shadow-pop focus:outline-none sm:rounded-panel", SIZES[size])}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-xl font-bold text-ink-900">{title}</h2>
            {description && <p id={descId} className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t("ui.close")} className="-m-1 flex min-h-11 min-w-11 items-center justify-center rounded-control text-muted hover:bg-faint hover:text-ink-900">
            <XIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}