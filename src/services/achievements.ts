import { collection, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage } from "@/lib/firebase/helpers";
import type { PageRequest } from "@/lib/pagination";
import { summarizeAchievements } from "@/lib/achievements/summary";
import { listMyResponses } from "@/services/assessments";
import { listClubs } from "@/services/clubs";
import { listAllEventsIncludingArchived } from "@/services/clubItems";
import { listMyMemberships } from "@/services/memberships";
import type { EventAttendance } from "@/types/attendance";

const SORT = [{ field: "checkedInAt", direction: "desc" as const }];
const mine = (uid: string) => query(collection(db, "event_attendance"), where("userId", "==", uid));

/** The signed-in student's own check-ins (rules: userId == uid), newest first. */
export const listMyAttendancePage = (uid: string, req: PageRequest = {}) =>
  listDocsPage<EventAttendance>(mine(uid), "event_attendance", SORT, req);
export const listMyAttendance = (uid: string) =>
  collectDocs<EventAttendance>(mine(uid), "event_attendance", SORT);

export async function loadAchievements(uid: string) {
  const [attendance, events, memberships, responses, clubs] = await Promise.all([
    listMyAttendance(uid), listAllEventsIncludingArchived(), listMyMemberships(uid), listMyResponses(uid), listClubs(),
  ]);
  return {
    ...summarizeAchievements({ attendance, events, memberships, responses }),
    clubNames: new Map(clubs.map((c) => [c.id, c.name])),
  };
}
