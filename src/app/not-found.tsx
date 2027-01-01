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
      actions={<Link href="/" className="inline-flex min-h-11 items-center rounded-control bg-pine-700 px-5 py-2.5 text-sm font-semibold text-white shadow-soft hover:bg-pine-800">{t("gerr.home")}</Link>}
    />
  );
}