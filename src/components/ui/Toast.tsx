"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { cn } from "@/utils/format";
import { XIcon } from "./Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";

type ToastKind = "success" | "error" | "info";
interface ToastItem { id: number; kind: ToastKind; message: string }
interface ToastApi { toast: (message: string, kind?: ToastKind) => void }

const ToastContext = createContext<ToastApi | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { t: tr } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((t) => t.id !== id)), []);

  const toast = useCallback((message: string, kind: ToastKind = "info") => {
    const id = nextId++;
    setItems((prev) => [...prev.slice(-3), { id, kind, message }]);
    setTimeout(() => dismiss(id), kind === "error" ? 7000 : 4000);
  }, [dismiss]);

  const api = useMemo(() => ({ toast }), [toast]);
  const tone = { success: "bg-mint-700", error: "bg-coral-600", info: "bg-ink-800" } as const;

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite" aria-atomic="false">
        {items.map((item) => (
          <div key={item.id} role={item.kind === "error" ? "alert" : "status"} className={cn("pointer-events-auto flex animate-slide-up items-start gap-3 rounded-lg px-4 py-3 text-sm text-white shadow-pop", tone[item.kind])}>
            <span dir="auto" className="flex-1">{item.message}</span>
            <button type="button" onClick={() => dismiss(item.id)} aria-label={tr("ui.dismiss")} className="-me-1 rounded p-0.5 opacity-80 hover:opacity-100">
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
