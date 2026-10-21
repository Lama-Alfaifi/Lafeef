import { NextResponse } from "next/server";
import type { Query } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";

export interface PublicStats {
  students: number;
  clubs: number;
  events: number;
  memberships: number;
  improvements: number;
  featuredClubs: { id: string; name: string; category: string; description: string }[];
  upcomingEvents: { id: string; title: string; startsAt: number; clubName: string }[];
}

const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: PublicStats } | null = null;

async function load(): Promise<PublicStats> {
  const db = adminDb();
  const count = async (q: Query) => (await q.count().get()).data().count;
  const [students, clubs, events, memberships, improvements, clubDocs, categoryDocs, eventDocs] = await Promise.all([
    count(db.collection("users").where("role", "==", "student")),
    count(db.collection("clubs").where("status", "==", "active")),
    count(db.collection("events")),
    count(db.collection("club_memberships").where("status", "==", "approved")),
    count(db.collection("recommendations").where("status", "==", "completed")),
    db.collection("clubs").where("status", "==", "active").limit(60).get(),
    db.collection("categories").get(),
    db.collection("events").where("startsAt", ">=", Date.now()).orderBy("startsAt").limit(4).get(),
  ]);
  const categories = new Map(categoryDocs.docs.map((d) => [d.id, String(d.data().name ?? "")]));
  const names = new Map(clubDocs.docs.map((d) => [d.id, String(d.data().name ?? "")]));
  // Only public-facing club fields are returned: never emails, phones or member data.
  const featuredClubs = clubDocs.docs.slice(0, 6).map((d) => {
    const c = d.data();
    return { id: d.id, name: String(c.name ?? ""), category: categories.get(String(c.categoryId)) ?? "", description: String(c.description ?? "").slice(0, 140) };
  });
  const upcomingEvents = eventDocs.docs.map((d) => {
    const e = d.data();
    return { id: d.id, title: String(e.title ?? ""), startsAt: Number(e.startsAt ?? 0), clubName: names.get(String(e.clubId)) ?? "" };
  });
  return { students, clubs, events, memberships, improvements, featuredClubs, upcomingEvents };
}

/** Public, read-only, cached for 5 minutes so the landing page can never hammer Firestore. */
export async function GET() {
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), data: await load() };
    return NextResponse.json(cache.data);
  } catch (e) {
    console.error("public stats failed", e);
    return NextResponse.json({ error: "Statistics are unavailable right now" }, { status: 503 });
  }
}