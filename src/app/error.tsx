"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { AlertIcon } from "@/components/ui/Icon";
import { StatePage } from "@/components/ui/StatePage";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Catches rendering errors below the root layout. The technical error is logged, never shown. */
export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatePage
      tone="danger"
      icon={<AlertIcon />}
      title={t("gerr.title")}
      description={t("gerr.desc")}
      actions={
        <>
          <Button onClick={reset}>{t("gerr.retry")}</Button>
          <Link href="/" className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-medium text-ink-700 ring-1 ring-brand-200 hover:bg-brand-50">{t("gerr.home")}</Link>
        </>
      }
    />
  );
}