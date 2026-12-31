import { apiGet, apiPost } from "@/lib/api";
import type { EventAttendanceCount } from "@/lib/analytics/attendance";
import type { MyEventStatusDto } from "@/lib/contracts/api";

export type MyEventStatus = MyEventStatusDto;

export interface EventPass {
  token: string;
  expiresAt: number;
}

export const getMyEventStatus = () => apiGet<MyEventStatus>("/api/events/mine");

export const setRsvp = (eventId: string, going: boolean) =>
  apiPost<{ ok: true; going: boolean }>("/api/events/rsvp", { eventId, going });

export const getEventPass = (eventId: string) =>
  apiPost<EventPass>("/api/events/pass", { eventId });


export interface CheckInResult {
  ok: true;
  alreadyCheckedIn: boolean;
  studentName: string;
}

export const checkInStudent = (eventId: string, token: string) =>
  apiPost<CheckInResult>("/api/events/checkin", { eventId, token });

export const getClubEventAttendance = (clubId: string) =>
  apiGet<{ stats: Record<string, EventAttendanceCount> }>(
    `/api/president/event-attendance?clubId=${encodeURIComponent(clubId)}`,
  );