import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { Club, ClubActivity, ClubEvent } from "@/types";
import type { Caller } from "../auth";
import { COLLECTION_SCHEMAS, parseFirestoreDoc, parseFirestoreDocs } from "@/lib/data/schemas";
import type { ClubMembership, PresidentAssignment } from "@/types";
import { collectPages, type Page, type PageRequest } from "@/lib/pagination";
import { resolvePageRequest } from "@/lib/pagination";
import { queryPage, scanAll } from "../pagination";

type Access = "full" | "public";

/** Non-members see discovery fields only: no contact details or president id. */
export function redactClub(club: Club, access: Access): Club {
  if (access === "full") return club;
  return { ...club, presidentId: null, contact: {}, socialLinks: [], location: undefined };
}

/** Non-members see title/time only: no location, description, hours or creator. */
export function redactEvent(event: ClubEvent, access: Access): ClubEvent {
  if (access === "full") return event;
  return { ...event, description: "", location: undefined, hours: undefined, createdBy: "" };
}

export function redactActivity(activity: ClubActivity, access: Access): ClubActivity {
  if (access === "full") return activity;
  return { ...activity, description: "", createdBy: "" };
}

interface ViewerClubs {
  memberClubIds: Set<string>;
  nomineeClubIds: Set<string>;
}

async function viewerClubs(db: Firestore, caller: Caller): Promise<ViewerClubs> {
  // One user's rows, read in bounded chunks (never a single unbounded query).
  const [memberships, assignments] = await Promise.all([
    scanAll(db.collection("club_memberships").where("userId", "==", caller.uid), [{ field: "requestedAt" }]),
    scanAll(db.collection("president_assignments").where("userId", "==", caller.uid), [{ field: "createdAt" }]),
  ]);
  const parsedMemberships = parseFirestoreDocs<ClubMembership>(
    "club_memberships", COLLECTION_SCHEMAS.club_memberships,
    memberships.map((d) => ({ id: d.id, data: d.data() })),
  );
  const parsedAssignments = parseFirestoreDocs<PresidentAssignment>(
    "president_assignments", COLLECTION_SCHEMAS.president_assignments,
    assignments.map((d) => ({ id: d.id, data: d.data() })),
  );
  return {
    memberClubIds: new Set(
      parsedMemberships.filter((m) => m.status === "approved").map((m) => m.clubId),
    ),
    nomineeClubIds: new Set(
      parsedAssignments.filter((a) => a.status === "pending").map((a) => a.clubId),
    ),
  };
}

function clubAccess(club: Club, caller: Caller, viewer: ViewerClubs): Access | null {
  const full = caller.role === "admin" || club.presidentId === caller.uid || viewer.memberClubIds.has(club.id);
  if (full) return "full";
  if (club.status !== "active" && !viewer.nomineeClubIds.has(club.id)) return null;
  return "public";
}

/** One page of visible clubs, ordered by name (id tie-breaker). */
export async function listVisibleClubsPage(
  db: Firestore, caller: Caller, request: PageRequest = {},
): Promise<Page<Club>> {
  const page = resolvePageRequest(request);
  const [raw, viewer] = await Promise.all([
    queryPage(db.collection("clubs"), [{ field: "name" }], page),
    viewerClubs(db, caller),
  ]);
  const items = parseFirestoreDocs<Club>(
    "clubs", COLLECTION_SCHEMAS.clubs, raw.docs.map((d) => ({ id: d.id, data: d.data() })),
  ).flatMap((club) => {
    const access = clubAccess(club, caller, viewer);
    return access ? [redactClub(club, access)] : [];
  });
  return { items, nextCursor: raw.nextCursor, hasMore: raw.hasMore, limit: raw.limit };
}

/** All visible clubs via bounded pages (aggregates/exports; capped scan). */
export async function listVisibleClubs(db: Firestore, caller: Caller): Promise<Club[]> {
  return collectPages((req) => listVisibleClubsPage(db, caller, req));
}

export async function getVisibleClub(db: Firestore, caller: Caller, clubId: string): Promise<Club | null> {
  const [snap, viewer] = await Promise.all([db.doc(`clubs/${clubId}`).get(), viewerClubs(db, caller)]);
  if (!snap.exists) return null;
  const club = parseFirestoreDoc<Club>("clubs", COLLECTION_SCHEMAS.clubs, snap.id, snap.data());
  if (!club) return null;
  const access = clubAccess(club, caller, viewer);
  return access ? redactClub(club, access) : null;
}

/** One page of visible events, ordered by start time (id tie-breaker). */
export async function listVisibleEventsPage(
  db: Firestore,
  caller: Caller,
  input: { clubId?: string; includeArchived?: boolean } & PageRequest = {},
): Promise<Page<ClubEvent>> {
  const page = resolvePageRequest(input);
  const base = input.clubId
    ? db.collection("events").where("clubId", "==", input.clubId)
    : db.collection("events");
  const [raw, viewer, attendance] = await Promise.all([
    queryPage(base, [{ field: "startsAt" }], page),
    viewerClubs(db, caller),
    input.includeArchived
      ? scanAll(db.collection("event_attendance").where("userId", "==", caller.uid), [{ field: "checkedInAt" }])
      : Promise.resolve(null),
  ]);
  const events = parseFirestoreDocs<ClubEvent>(
    "events", COLLECTION_SCHEMAS.events, raw.docs.map((d) => ({ id: d.id, data: d.data() })),
  );
  // Batch-load only this page's clubs instead of the whole collection.
  const clubIds = [...new Set(events.map((e) => e.clubId))];
  const clubDocs = clubIds.length ? await db.getAll(...clubIds.map((id) => db.doc(`clubs/${id}`))) : [];
  const clubs = new Map(parseFirestoreDocs<Club>(
    "clubs", COLLECTION_SCHEMAS.clubs,
    clubDocs.filter((d) => d.exists).map((d) => ({ id: d.id, data: d.data() })),
  ).map((c) => [c.id, c]));
  const attended = new Set(attendance?.map((d) => String(d.data().eventId)) ?? []);
  const items = events.flatMap((event) => {
    const club = clubs.get(event.clubId);
    if (!club) return [];
    const access = clubAccess(club, caller, viewer);
    if (!access && !attended.has(event.id)) return [];
    if (event.archivedAt && !(input.includeArchived && (access === "full" || attended.has(event.id)))) return [];
    return [redactEvent(event, access === "full" || attended.has(event.id) ? "full" : "public")];
  });
  return { items, nextCursor: raw.nextCursor, hasMore: raw.hasMore, limit: raw.limit };
}

/** All visible events via bounded pages (aggregates/exports; capped scan). */
export async function listVisibleEvents(
  db: Firestore,
  caller: Caller,
  input: { clubId?: string; includeArchived?: boolean } = {},
): Promise<ClubEvent[]> {
  return collectPages((req) => listVisibleEventsPage(db, caller, { ...input, ...req }));
}

/** One page of a club's activities, newest first (id tie-breaker). */
export async function listVisibleActivitiesPage(
  db: Firestore,
  caller: Caller,
  clubId: string,
  request: PageRequest = {},
): Promise<Page<ClubActivity>> {
  const page = resolvePageRequest(request);
  const [raw, clubSnap, viewer] = await Promise.all([
    queryPage(
      db.collection("activities").where("clubId", "==", clubId),
      [{ field: "occurredAt", direction: "desc" }], page,
    ),
    db.doc(`clubs/${clubId}`).get(),
    viewerClubs(db, caller),
  ]);
  const club = clubSnap.exists
    ? parseFirestoreDoc<Club>("clubs", COLLECTION_SCHEMAS.clubs, clubSnap.id, clubSnap.data())
    : null;
  if (!club || !clubAccess(club, caller, viewer)) {
    return { items: [], nextCursor: null, hasMore: false, limit: page.limit };
  }
  const full =
    caller.role === "admin" || club.presidentId === caller.uid || viewer.memberClubIds.has(clubId);
  const items = parseFirestoreDocs<ClubActivity>(
    "activities", COLLECTION_SCHEMAS.activities, raw.docs.map((d) => ({ id: d.id, data: d.data() })),
  ).map((a) => redactActivity(a, full ? "full" : "public"));
  return { items, nextCursor: raw.nextCursor, hasMore: raw.hasMore, limit: raw.limit };
}

/** All of a club's activities via bounded pages (capped scan). */
export async function listVisibleActivities(
  db: Firestore,
  caller: Caller,
  clubId: string,
): Promise<ClubActivity[]> {
  return collectPages((req) => listVisibleActivitiesPage(db, caller, clubId, req));
}
