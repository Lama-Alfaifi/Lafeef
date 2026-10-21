"use client";

import Link from "next/link";
import { CompassIcon } from "@/components/ui/Icon";
import { StatePage } from "@/components/ui/StatePage";
import { useI18n } from "@/lib/i18n/I18nProvider";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <StatePage
      icon={<CompassIcon />}
      title={t("nf.title")}
      description={t("nf.desc")}
      actions={<Link href="/" className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">{t("gerr.home")}</Link>}
    />
  );
}