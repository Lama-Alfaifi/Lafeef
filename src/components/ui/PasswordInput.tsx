"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { EyeIcon, EyeOffIcon } from "./Icon";
import { Input } from "./Field";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "aria-label"> & { label: string };

/** Password field with a show/hide toggle. `label` is the field's accessible name (the toggle sits inside the visual label). */
export function PasswordInput({ label, className, ...rest }: Props) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...rest} aria-label={label} type={show ? "text" : "password"} dir="ltr" className={cn("pe-10", className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t("pw.hide") : t("pw.show")}
        aria-pressed={show}
        className="absolute inset-y-0 end-0 flex items-center rounded-e-lg px-3 text-slate-500 hover:text-ink-800"
      >
        {show ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}