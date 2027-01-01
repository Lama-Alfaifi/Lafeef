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
      <Input {...rest} aria-label={label} type={show ? "text" : "password"} dir="ltr" className={cn("pe-12", className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t("pw.hide") : t("pw.show")}
        aria-pressed={show}
        className="absolute inset-y-0 end-0 flex min-w-11 items-center justify-center rounded-e-control px-3 text-muted hover:text-ink-900"
      >
        {show ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}