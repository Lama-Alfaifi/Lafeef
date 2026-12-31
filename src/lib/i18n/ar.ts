import { baseEn, type MessageKey } from "./en";
import { authMessages } from "./messages/auth";
import { errorsMessages } from "./messages/errors";
import { sharedMessages } from "./messages/shared";
import { studentMessages } from "./messages/student";
import { studentMoreMessages } from "./messages/studentMore";
import { presidentMessages } from "./messages/president";
import { presidentMoreMessages } from "./messages/presidentMore";
import { adminMessages } from "./messages/admin";
import { achievementsMessages } from "./messages/achievements";


// Record<MessageKey, string> => the compiler fails if any key is missing.
const base: Record<keyof typeof baseEn, string> = {
  "common.loading": "جارٍ التحميل…",
  "common.save": "حفظ",
  "common.cancel": "إلغاء",
  "common.delete": "حذف",
  "common.edit": "تعديل",
  "common.back": "رجوع",
  "common.search": "بحث",
  "common.login": "تسجيل الدخول",
  "common.signup": "إنشاء حساب",
  "common.logout": "تسجيل الخروج",
  "common.support": "خدمة العملاء",
  "common.language": "اللغة",
  "common.account": "الحساب",
  "common.notifications": "الإشعارات",
  "common.noNotifications": "ما عندك إشعارات جديدة.",
  "common.markAllRead": "تحديد الكل كمقروء",
  "common.tryAgain": "حاول مرة أخرى",
  "common.skip": "تخطَّ إلى المحتوى",
  "common.homeAria": "الصفحة الرئيسية للفيف",

  "nav.home": "الرئيسية",
  "nav.dashboard": "لوحة التحكم",
  "nav.exploreClubs": "استكشاف الأندية",
  "nav.myClubs": "أنديتي",
  "nav.clubs": "الأندية",
  "nav.events": "الفعاليات",
  "nav.news": "الأخبار",
  "nav.weeklyAssessment": "التقييم الأسبوعي",
  "nav.weeklyAssessments": "التقييمات الأسبوعية",
  "nav.assessments": "التقييمات",
  "nav.myActivity": "نشاطي",
  "nav.activities": "الأنشطة",
  "nav.members": "الأعضاء",
  "nav.users": "المستخدمون",
  "nav.membershipRequests": "طلبات العضوية",
  "nav.analytics": "التحليلات",
  "nav.aiInsights": "رؤى الذكاء الاصطناعي",
  "nav.recommendations": "التوصيات",
  "nav.clubSettings": "إعدادات النادي",
  "nav.settings": "الإعدادات",
  "nav.categories": "التصنيفات",
  "nav.reports": "التقارير",
  "nav.notifications": "الإشعارات",
  "nav.profile": "الملف الشخصي",
  "nav.announcements": "الإعلانات",
  "nav.new": "جديد",
  "nav.edit": "تعديل",
  "nav.details": "التفاصيل",

  "role.student": "طالب",
  "role.president": "رئيس نادٍ",
  "role.admin": "الإدارة",

  "shell.openMenu": "فتح القائمة",
  "shell.closeMenu": "إغلاق القائمة",
  "shell.mainNav": "التنقل الرئيسي",
  "shell.navDialog": "التنقل",
  "shell.accountMenu": "قائمة الحساب",
  "shell.myProfile": "ملفي الشخصي",
  "shell.unread": "{n} غير مقروء",
  "shell.notificationsAria": "الإشعارات",
  "shell.notificationsAriaUnread": "الإشعارات، {n} غير مقروء",

  "landing.sections": "الأقسام",
  "landing.nav.numbers": "الأرقام",
  "landing.hero.title": "اعثر على من يشاركك اهتمامك. انضم إلى نادٍ. وطوّره كل أسبوع.",
  "landing.hero.body":
    "تجمع لفيف كل أندية الجامعة في مكان واحد: اكتشف الأندية، وشارك في الفعاليات، وقدّم تقييماً أسبوعياً سرياً يظهر مجمعاً فقط، وراقب ناديك وهو يتحسّن أسبوعاً بعد أسبوع.",
  "landing.hero.cta": "أنشئ حسابك",
  "landing.hero.have": "عندي حساب",
  "landing.sticker.students": "طلاب على لفيف",
  "landing.numbers.title": "المجتمع الآن",
  "landing.numbers.failed": "الأرقام المباشرة غير متاحة حالياً. حاول بعد دقائق.",
  "landing.stat.students": "الطلاب",
  "landing.stat.clubs": "أندية نشطة",
  "landing.stat.events": "الفعاليات",
  "landing.stat.improvements": "تحسينات مكتملة",
  "landing.hint.students": "مسجّلون في المنصة",
  "landing.hint.clubs": "مفتوحة لأعضاء جدد",
  "landing.hint.events": "أنشأها رؤساء الأندية",
  "landing.hint.improvements": "توصيات نفّذتها الأندية",
  "landing.roles.title": "مصمَّمة للجميع في الحرم الجامعي",
  "landing.roles.student.title": "الطلاب",
  "landing.roles.student.body":
    "تصفّح الأندية، وانضم بنقرة واحدة، وتابع الفعاليات القادمة، وأجب عن تقييم أسبوعي قصير. إجاباتك سرية وتظهر مجمعة فقط.",
  "landing.roles.president.title": "رؤساء الأندية",
  "landing.roles.president.body":
    "تابع المشاركة والرضا أسبوعاً بأسبوع، واقرأ رؤى الذكاء الاصطناعي المبنية على إجابات حقيقية، وتتبّع كل تحسين تجرّبه.",
  "landing.roles.admin.title": "المسؤولون",
  "landing.roles.admin.body":
    "أنشئ الأندية والتصنيفات، وعيّن الرؤساء، وقارن أداء كل نادٍ في الجامعة.",
  "landing.clubs.title": "أندية تستحق الاكتشاف",
  "landing.clubs.signupLink": "سجّل لتشاهد كل الأندية",
  "landing.clubs.empty":
    "لا توجد أندية مفتوحة بعد. ستظهر هنا فور أن ينشئ المسؤول أول نادٍ.",
  "landing.clubs.fallbackDesc": "نادٍ جديد على لفيف.",
  "landing.events.title": "قريباً",
  "landing.events.empty": "لا توجد فعاليات قادمة بعد. يضيفها رؤساء الأندية هنا أثناء تخطيطهم.",
  "landing.events.at": "{club} · {time}",
  "landing.cta.title": "جاهز لترى ما يدور في جامعتك؟",
  "landing.cta.create": "إنشاء حساب",

  "auth.loginTitle": "أهلاً بعودتك",
  "auth.loginSub": "سجّل دخولك للمتابعة.",
  "auth.signupTitle": "أنشئ حسابك",
  "auth.email": "البريد الإلكتروني",
  "auth.password": "كلمة المرور",
  "auth.confirmPassword": "تأكيد كلمة المرور",
  "auth.fullName": "الاسم الكامل",
  "auth.forgot": "نسيت كلمة المرور؟",
  "auth.noAccount": "ما عندك حساب؟",
  "auth.haveAccount": "عندك حساب؟",
  "auth.sendReset": "إرسال رابط الاستعادة",
  "auth.resetSent": "إذا كان هناك حساب لـ {email}، فرابط الاستعادة في الطريق.",

  "greeting.welcome": "أهلاً بعودتك يا {name}",

  "scn.countLabel": "تم تسجيل حضورهم في هذي الجلسة:",
  "scn.checkedIn": "تم تسجيل حضور:",
  "scn.alreadyIn": "سبق تسجيل حضور:",
  "scn.student": "طالب",
};
export const ar: Record<MessageKey, string> = {
  ...base,
  ...authMessages.ar,
  ...errorsMessages.ar,
  ...sharedMessages.ar,
  ...studentMessages.ar,
  ...studentMoreMessages.ar,
  ...presidentMessages.ar,
  ...presidentMoreMessages.ar,
  ...adminMessages.ar,
  ...achievementsMessages.ar,
};
