import { apiPost } from "@/lib/api";
import type { AiLanguage } from "@/lib/ai/language";

export const setClubLanguage = (clubId: string, language: AiLanguage) =>
  apiPost<{ ok: true; language: AiLanguage }>("/api/president/language", { clubId, language });