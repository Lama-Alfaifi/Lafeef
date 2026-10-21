import type { AiLanguage } from "@/lib/ai/language";

interface Message {
  title: string;
  body: string;
}

export function assessmentNewMessage(lang: AiLanguage, clubName: string): Message {
  return lang === "ar"
    ? { title: "تقييم أسبوعي جديد", body: `لديك تقييم أسبوعي جديد لنادي ${clubName}.` }
    : { title: "New weekly assessment", body: `You have a new weekly assessment for ${clubName}.` };
}

export function reportReadyMessage(lang: AiLanguage, clubName: string, weekId: string): Message {
  return lang === "ar"
    ? { title: "التقرير الأسبوعي بالذكاء الاصطناعي جاهز", body: `تقرير نادي ${clubName} (${weekId}) جاهز.` }
    : { title: "Weekly AI report ready", body: `The report for ${clubName} (${weekId}) is ready.` };
}

export function newRecommendationsMessage(lang: AiLanguage, count: number): Message {
  return lang === "ar"
    ? { title: "توصيات جديدة", body: `تم إنشاء ${count} توصية جديدة.` }
    : { title: "New recommendations", body: `${count} new recommendation(s) were generated.` };
}