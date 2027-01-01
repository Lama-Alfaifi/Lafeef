"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/format";

export interface DropdownItem { label: string; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean }

const itemClass = (danger?: boolean) =>
  cn("flex min-h-11 w-full items-center rounded-control px-3 py-2 text-start text-sm font-medium", danger ? "text-clay-700 hover:bg-clay-50" : "text-ink-800 hover:bg-faint", "aria-disabled:pointer-events-none aria-disabled:opacity-50");

/**
 * Menu button. Keyboard: Enter/Space/ArrowDown opens, Arrow keys move, Home/End jump, Esc closes
 * and returns focus to the trigger, Tab closes. Clicking outside closes.
 */
export function Dropdown({ label, trigger, items, align = "end" }: { label: string; trigger: React.ReactNode; items: DropdownItem[]; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const menuItems = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);

  useEffect(() => {
    if (!open) return;
    menuItems()[0]?.focus();
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function onMenuKey(e: React.KeyboardEvent) {
    const els = menuItems();
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); els[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); els[els.length - 1]?.focus(); }
  }

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control border border-line bg-surface p-1 transition duration-fast hover:border-muted hover:bg-faint sm:pe-3"
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className={cn("absolute z-40 mt-2 min-w-48 animate-pop rounded-card border border-line bg-surface p-1.5 shadow-pop", align === "end" ? "end-0" : "start-0")}
        >
          {items.map((it) =>
            it.href && !it.disabled ? (
              <Link key={it.label} href={it.href} role="menuitem" tabIndex={-1} className={itemClass(it.danger)} onClick={() => setOpen(false)}>{it.label}</Link>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={it.disabled || undefined}
                className={itemClass(it.danger)}
                onClick={() => { if (it.disabled) return; setOpen(false); it.onSelect?.(); }}
              >
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}