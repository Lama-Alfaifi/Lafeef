import type { Locale } from "./core";

interface Forms {
  one: string;
  two?: string;
  few?: string;
  other: string;
}
type PluralSet = Record<Locale, Forms>;

const RULES: Record<Locale, Intl.PluralRules> = {
  en: new Intl.PluralRules("en"),
  ar: new Intl.PluralRules("ar"),
};

/** Picks the grammatical form for `n` (Arabic has one/two/few/other) and fills `{n}`. */
export function pluralize(locale: Locale, n: number, set: PluralSet): string {
  const cat = RULES[locale].select(n);
  const f = set[locale];
  const template =
    cat === "one" ? f.one : cat === "two" ? (f.two ?? f.other) : cat === "few" ? (f.few ?? f.other) : f.other;
  return template.replace("{n}", String(n));
}

export const PLURALS = {
  clubs: {
    en: { one: "{n} club", other: "{n} clubs" },
    ar: { one: "نادٍ واحد", two: "ناديان", few: "{n} أندية", other: "{n} نادٍ" },
  },
  events: {
    en: { one: "{n} event", other: "{n} events" },
    ar: { one: "فعالية واحدة", two: "فعاليتان", few: "{n} فعاليات", other: "{n} فعالية" },
  },
  questions: {
    en: { one: "{n} question", other: "{n} questions" },
    ar: { one: "سؤال واحد", two: "سؤالان", few: "{n} أسئلة", other: "{n} سؤالاً" },
  },
  assessmentsWaiting: {
    en: { one: "You have {n} assessment waiting.", other: "You have {n} assessments waiting." },
    ar: { one: "عندك تقييم واحد بانتظارك.", two: "عندك تقييمان بانتظارك.", few: "عندك {n} تقييمات بانتظارك.", other: "عندك {n} تقييماً بانتظارك." },
  },
  weeklyWaiting: {
    en: { one: "You have {n} weekly assessment waiting.", other: "You have {n} weekly assessments waiting." },
    ar: { one: "عندك تقييم أسبوعي واحد بانتظارك.", two: "عندك تقييمان أسبوعيان بانتظارك.", few: "عندك {n} تقييمات أسبوعية بانتظارك.", other: "عندك {n} تقييماً أسبوعياً بانتظارك." },
  },
  finishedEvents: {
    en: { one: "{n} finished event", other: "{n} finished events" },
    ar: { one: "فعالية منتهية واحدة", two: "فعاليتين منتهيتين", few: "{n} فعاليات منتهية", other: "{n} فعالية منتهية" },
  },
  approvedMembers: {
    en: { one: "{n} approved member", other: "{n} approved members" },
    ar: { one: "عضو واحد معتمد", two: "عضوان معتمدان", few: "{n} أعضاء معتمدين", other: "{n} عضواً معتمداً" },
  },
  studentsWaiting: {
    en: { one: "{n} student is waiting for your decision.", other: "{n} students are waiting for your decision." },
    ar: { one: "طالب واحد بانتظار قرارك.", two: "طالبان بانتظار قرارك.", few: "{n} طلاب بانتظار قرارك.", other: "{n} طالباً بانتظار قرارك." },
  },
  membersNotified: {
    en: { one: "Posted. {n} member notified.", other: "Posted. {n} members notified." },
    ar: { one: "تم النشر. تم إشعار عضو واحد.", two: "تم النشر. تم إشعار عضوين.", few: "تم النشر. تم إشعار {n} أعضاء.", other: "تم النشر. تم إشعار {n} عضواً." },
  },
  responses: {
    en: { one: "{n} response", other: "{n} responses" },
    ar: { one: "إجابة واحدة", two: "إجابتان", few: "{n} إجابات", other: "{n} إجابة" },
  },
  mentions: {
    en: { one: "{n} mention", other: "{n} mentions" },
    ar: { one: "إشارة واحدة", two: "إشارتان", few: "{n} إشارات", other: "{n} إشارة" },
  },
  membersResponded: {
    en: { one: "{n} member", other: "{n} members" },
    ar: { one: "عضو واحد", two: "عضوان", few: "{n} أعضاء", other: "{n} عضواً" },
  },
} satisfies Record<string, PluralSet>;