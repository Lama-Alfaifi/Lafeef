"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubCard } from "@/components/features/ClubCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listCategories } from "@/services/categories";
import { listActiveClubs } from "@/services/clubs";
import { listMyMemberships } from "@/services/memberships";
import { filterClubs, type ClubSort } from "@/utils/clubs";

const PAGE_SIZE = 12;

export default function ExploreClubsPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [clubs, categories, memberships] = await Promise.all([listActiveClubs(), listCategories(), listMyMemberships(uid)]);
    return { clubs, categories, status: new Map(memberships.map((m) => [m.clubId, m.status])) };
  }, [uid]);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState<ClubSort>("name");

  const catName = useMemo(() => new Map((data?.categories ?? []).map((c) => [c.id, c.name])), [data]);
  const filtered = useMemo(() => filterClubs(data?.clubs ?? [], { query, categoryId, sort }, catName), [data, query, categoryId, sort, catName]);
  const pager = usePagination(filtered, PAGE_SIZE);
  const filtering = query.trim() !== "" || categoryId !== "";
  const clear = () => { setQuery(""); setCategoryId(""); };

  return (
    <>
      <PageHeader title={t("cl.title")} description={t("cl.desc")} />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_180px]">
        <SearchInput value={query} onChange={setQuery} label={t("cl.searchLabel")} placeholder={t("cl.searchPh")} />
        <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t("cl.filterCat")}>
          <option value="">{t("cl.allCats")}</option>
          {data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as ClubSort)} aria-label={t("cl.sortLabel")}>
          <option value="name">{t("cl.sortName")}</option>
          <option value="newest">{t("cl.sortNewest")}</option>
        </Select>
      </div>
      <AsyncView loading={loading} error={error} onRetry={reload} rows={4}>
        {data && (
          <>
            <p className="mb-3 text-sm text-slate-500" aria-live="polite">
              {pluralize(locale, filtered.length, PLURALS.clubs)}
              {filtering && <Button variant="ghost" size="sm" className="ms-2" onClick={clear}>{t("cl.clear")}</Button>}
            </p>
            {filtered.length === 0 ? (
              <EmptyState
                title={t("cl.none.title")}
                description={data.clubs.length ? t("cl.none.try") : t("cl.none.empty")}
                action={filtering ? <Button variant="secondary" size="sm" onClick={clear}>{t("cl.clear")}</Button> : undefined}
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {pager.items.map((c) => <ClubCard key={c.id} club={c} categoryName={catName.get(c.categoryId)} membershipStatus={data.status.get(c.id)} />)}
                </div>
                <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("cl.pages")} />
              </>
            )}
            <p className="mt-6 text-center text-sm text-slate-500">{t("cl.looking")} <Link className="text-brand-600 hover:underline" href="/my-clubs">{t("nav.myClubs")}</Link></p>
          </>
        )}
      </AsyncView>
    </>
  );
}