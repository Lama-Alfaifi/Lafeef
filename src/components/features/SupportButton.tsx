"use client";

import { useEffect, useRef, useState } from "react";
import { HeadsetIcon, MailIcon } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";

/** Set NEXT_PUBLIC_SUPPORT_EMAIL to show a real contact address. Nothing is invented when it is missing. */
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() ?? "";

/** Customer-support pill for the top corner. Opens a small panel; Esc or a click outside closes it. */
export function SupportButton({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 rounded-full bg-mint-100 px-3.5 py-2 text-sm font-semibold text-mint-700 transition duration-200 hover:bg-mint-200 active:scale-[0.97]"
      >
        <HeadsetIcon className="h-4 w-4" />
        <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{t("common.support")}</span>
      </button>
      {open && (
        <div role="dialog" aria-label={t("support.dialog")} className="absolute end-0 z-50 mt-2 w-72 max-w-[85vw] animate-pop rounded-2xl border-2 border-white bg-sun-50 p-4 shadow-pop">
          <p className="font-display text-base font-black text-ink-900">{t("support.title")}</p>
          <p className="mt-1 text-sm text-ink-700">{t("support.body")}</p>
          {SUPPORT_EMAIL ? (
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t("support.subject"))}`}
              dir="ltr"
              className="mt-3 flex items-center gap-2 break-all rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-brand-700 ring-1 ring-sun-200 transition hover:bg-brand-50"
            >
              <MailIcon className="h-4 w-4" />
              {SUPPORT_EMAIL}
            </a>
          ) : (
            <p className="mt-3 rounded-xl bg-white px-3 py-2.5 text-sm text-ink-700 ring-1 ring-sun-200">{t("support.notSetUp")}</p>
          )}
        </div>
      )}
    </div>
  );
}