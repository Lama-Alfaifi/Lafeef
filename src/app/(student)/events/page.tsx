"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { EventCalendar } from "@/components/features/EventCalendar";
import { EventPassPanel } from "@/components/features/EventPassPanel";
import { CategoryMotif, ClubIdentityMark } from "@/components/features/VisualIndex";
import { WeekRhythm } from "@/components/features/SemesterTableScene";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { EmptyState } from "@/components/ui/States";
import { FilterBar } from "@/components/ui/FilterBar";
import { CheckIcon, ClockIcon, PinIcon } from "@/components/ui/Icon";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { useAuth } from "@/lib/auth/AuthProvider";
import { checkInState } from "@/lib/checkin/window";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getMyEventStatus, setRsvp } from "@/services/attendance";
import { listAllEvents } from "@/services/clubItems";
import { listClubs } from "@/services/clubs";
import { listMyMemberships } from "@/services/memberships";
import type { ClubEvent } from "@/types";
import { partitionByTime } from "@/utils/calendar";
import { formatDate } from "@/utils/format";

interface CardProps {
  event: ClubEvent;
  club: string;
  mine: boolean;
  initialGoing: boolean;
  attended: boolean;
}

function EventCard({ event, club, mine, initialGoing, attended }: CardProps) {
  const { t, formatDate: fmt } = useI18n();
  const d = new Date(event.startsAt);
  const [going, setGoing] = useState(initialGoing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const state = checkInState(event.startsAt);

  const toggle = async (next: boolean) => {
    setBusy(true);
    setError("");
    try {
      await setRsvp(event.id, next);
      setGoing(next);
      if (!next) setShowPass(false);
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="flex gap-5 border-t border-line py-5 first:border-t-0 first:pt-0">
      <div aria-hidden="true" className="w-14 shrink-0">
        <span className="block font-display text-4xl font-semibold leading-none tabular-nums text-ink-900">{d.getDate()}</span>
        <span className="mt-1 block text-sm text-muted">{fmt(d, { month: "short" })}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 dir="auto" className="break-words font-display text-2xl font-semibold leading-snug text-ink-900">{event.title}</h2>
          {mine && <Badge tone="green">{t("ev.yourClub")}</Badge>}
          {attended && <Badge tone="green">{t("ev.attended")}</Badge>}
        </div>
        <p dir="auto" className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted"><span className="inline-flex items-center gap-2"><ClubIdentityMark name={club} size="sm" className="h-7 w-7 text-xs" /><span className="font-semibold">{club}</span></span><span className="inline-flex items-center gap-1"><ClockIcon className="h-4 w-4" />{formatDate(event.startsAt)}</span>{event.location && <span className="inline-flex items-center gap-1"><PinIcon className="h-4 w-4" />{event.location}</span>}</p>
        {event.description && <p dir="auto" className="mt-2 line-clamp-3 break-words text-sm leading-relaxed text-muted">{event.description}</p>}

        {mine && !attended && state !== "closed" && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {going ? (
              <>
                <Badge tone="green"><CheckIcon className="h-3.5 w-3.5" />{t("ev.going")}</Badge>
                {state === "open" && (
                  <Button size="sm" onClick={() => setShowPass((v) => !v)}>
                    {showPass ? t("ev.hidePass") : t("ev.showPass")}
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => toggle(false)}>
                  {t("ev.cancelRsvp")}
                </Button>
              </>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => toggle(true)}>
                {t("ev.rsvp")}
              </Button>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-2 rounded-control border border-clay-200 bg-clay-50 px-3 py-2 text-sm font-semibold text-clay-700">{error}</p>}
        {showPass && going && <EventPassPanel eventId={event.id} />}
      </div>
    </article>
  );
}

export default function EventsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const uid = user!.uid;
  const [tab, setTab] = useState("upcoming");
  const [query, setQuery] = useState("");
  const [clubId, setClubId] = useState("");
  const { data, loading, error, reload } = useAsync(async () => {
    const [events, clubs, memberships, status] = await Promise.all([
      listAllEvents(),
      listClubs(),
      listMyMemberships(uid),
      getMyEventStatus(),
    ]);
    const active = clubs.filter((c) => c.status === "active");
    return {
      events,
      active,
      names: new Map(active.map((c) => [c.id, c.name])),
      mine: new Set(memberships.filter((m) => m.status === "approved").map((m) => m.clubId)),
      rsvps: new Set(status.rsvps),
      attended: new Set(status.attended),
    };
  }, [uid]);

  const visible = useMemo(() => {
    if (!data) return [];
    const term = query.trim().toLowerCase();
    return data.events.filter((e) => data.names.has(e.clubId) && (!clubId || e.clubId === clubId) && (!term || `${e.title} ${e.description} ${e.location ?? ""}`.toLowerCase().includes(term)));
  }, [data, query, clubId]);
  const { upcoming, past } = useMemo(() => partitionByTime(visible, (e) => e.startsAt, Date.now()), [visible]);
  const upcomingPager = usePagination(upcoming, 8);
  const pastPager = usePagination(past, 8);
  const calendarEvents = useMemo(() => visible.map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt, subtitle: data?.names.get(e.clubId) })), [visible, data]);

  const list = (pager: typeof upcomingPager, emptyTitle: string) =>
    pager.total === 0 ? <EmptyState variant={query || clubId ? "no-results" : "no-data"} title={emptyTitle} description={query || clubId ? t("ev.clearHint") : undefined} /> : (
      <>
        <ul>
          {pager.items.map((e) => (
            <li key={e.id}>
              <EventCard
                event={e}
                club={data!.names.get(e.clubId) ?? ""}
                mine={data!.mine.has(e.clubId)}
                initialGoing={data!.rsvps.has(e.id)}
                attended={data!.attended.has(e.id)}
              />
            </li>
          ))}
        </ul>
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("ev.pages")} />
      </>
    );

  return (
    <>
      <PageHeader title={t("ev.title")} description={t("ev.desc")} />
      <FilterBar label={t("ev.searchLabel")}>
        <SearchInput value={query} onChange={setQuery} label={t("ev.searchLabel")} placeholder={t("ev.searchPh")} />
        <Select value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label={t("ev.filterClub")}>
          <option value="">{t("ev.allClubs")}</option>
          {data?.active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </FilterBar>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {upcoming.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
            <WeekRhythm active={upcoming.map((e) => new Date(e.startsAt).getDay())} label={t("ev.upcoming")} />
            <CategoryMotif seed={upcoming.map((e) => e.clubId).join("-")} className="h-8 w-16" />
          </div>
        )}
        <Tabs id="events" label={t("ev.views")} value={tab} onChange={setTab} items={[
          { value: "upcoming", label: t("ev.upcoming"), count: upcoming.length },
          { value: "past", label: t("ev.past"), count: past.length },
          { value: "calendar", label: t("ev.calendar") },
        ]} />
        <TabPanel id="events" value="upcoming" active={tab}>{list(upcomingPager, t("ev.noUpcoming"))}</TabPanel>
        <TabPanel id="events" value="past" active={tab}>{list(pastPager, t("ev.noPast"))}</TabPanel>
        <TabPanel id="events" value="calendar" active={tab}><EventCalendar events={calendarEvents} /></TabPanel>
      </AsyncView>
    </>
  );
}