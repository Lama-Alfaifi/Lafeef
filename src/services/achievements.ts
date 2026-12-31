import { collection, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import { summarizeAchievements } from "@/lib/achievements/summary";
import { listMyResponses } from "@/services/assessments";
import { listClubs } from "@/services/clubs";
import { listAllEventsIncludingArchived } from "@/services/clubItems";
import { listMyMemberships } from "@/services/memberships";
import type { EventAttendance } from "@/types/attendance";

/** The signed-in student's own check-ins (allowed by the Firestore rules: userId == uid). */
export const listMyAttendance = (uid: string) =>
  listDocs<EventAttendance>(query(collection(db, "event_attendance"), where("userId", "==", uid)));

export async function loadAchievements(uid: string) {
  const [attendance, events, memberships, responses, clubs] = await Promise.all([
    listMyAttendance(uid), listAllEventsIncludingArchived(), listMyMemberships(uid), listMyResponses(uid), listClubs(),
  ]);
  return {
    ...summarizeAchievements({ attendance, events, memberships, responses }),
    clubNames: new Map(clubs.map((c) => [c.id, c.name])),
  };
}