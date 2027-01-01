
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { IBM_Plex_Sans_Arabic, Markazi_Text } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  dirOf,
  isLocale,
} from "@/lib/i18n/core";

// Display serif: an Arabic+Latin pair drawn as partners (OFL).
const markazi = Markazi_Text({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Lafeef", template: "%s · Lafeef" },
  description:
    "AI-powered university club management and continuous improvement platform.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#22303f",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const raw = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;

  return (
    <html
      lang={locale}
      dir={dirOf(locale)}
      className={`${markazi.variable} ${plexArabic.variable}`}
    >
      <body>
        <I18nProvider initialLocale={locale}>
          <AuthProvider>
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}