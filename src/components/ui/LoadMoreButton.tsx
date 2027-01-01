"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { Button } from "./Button";

/** Load-more control for cursor-paged lists; renders nothing at the end. */
export function LoadMoreButton({
  hasMore, loading, onClick,
}: { hasMore: boolean; loading?: boolean; onClick: () => void }) {
  const { t } = useI18n();
  if (!hasMore) return null;
  return (
    <div className="mt-6 flex justify-center">
      <Button variant="secondary" loading={loading} onClick={onClick}>
        {t("common.loadMore")}
      </Button>
    </div>
  );
}
