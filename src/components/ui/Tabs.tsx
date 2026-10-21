"use client";

import { useRef } from "react";
import { cn } from "@/utils/format";

export interface TabItem { value: string; label: string; count?: number }

const tabId = (id: string, value: string) => `${id}-tab-${value}`;
const panelId = (id: string, value: string) => `${id}-panel-${value}`;

/**
 * Controlled tabs. `id` ties tabs to panels; render <TabPanel id=… value=… active=…> for content.
 * Keyboard: Left/Right (mirrored in RTL), Home, End. Scrolls horizontally on narrow screens.
 */
export function Tabs({ id, label, items, value, onChange }: { id: string; label: string; items: TabItem[]; value: string; onChange: (value: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: React.KeyboardEvent) {
    const rtl = listRef.current ? getComputedStyle(listRef.current).direction === "rtl" : false;
    const i = items.findIndex((t) => t.value === value);
    let next = i;
    if (e.key === "ArrowRight") next = i + (rtl ? -1 : 1);
    else if (e.key === "ArrowLeft") next = i + (rtl ? 1 : -1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    else return;
    e.preventDefault();
    const target = items[(next + items.length) % items.length]!;
    onChange(target.value);
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(id, target.value))}`)?.focus();
  }

  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1.5 overflow-x-auto rounded-full bg-white/80 p-1.5 shadow-card">
      {items.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            id={tabId(id, t.value)}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={panelId(id, t.value)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition duration-200",
              active ? "bg-brand-500 text-white shadow-glow" : "text-ink-700 hover:bg-brand-50",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cn("ms-2 rounded-full px-2 py-0.5 text-xs", active ? "bg-white/25 text-white" : "bg-sun-100 text-sun-700")}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ id, value, active, children }: { id: string; value: string; active: string; children: React.ReactNode }) {
  if (value !== active) return null;
  return (
    <div role="tabpanel" id={panelId(id, value)} aria-labelledby={tabId(id, value)} tabIndex={0} className="pt-4">
      {children}
    </div>
  );
}