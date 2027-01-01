import { apiPost } from "@/lib/api";

/** President/admin only (enforced server-side, with audit log). `null` removes future/default hours. */
export const setEventHours = (eventId: string, hours: number | null) =>
  apiPost<{ ok: true; hours: number | null }>("/api/events/hours", { eventId, hours });
