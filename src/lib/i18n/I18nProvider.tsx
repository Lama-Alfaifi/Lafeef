"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  LOCALE_COOKIE,
  dirOf,
  intlLocale,
  translate,
  type Locale,
  type MessageKey,
  type Params,
} from "./core";

interface I18nValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, params?: Params) => string;
  formatDate: (d: Date | number, opts?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (n: number, opts?: Intl.NumberFormatOptions) => string;
}

const Ctx = createContext<I18nValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    document.documentElement.dir = dirOf(l);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const loc = intlLocale(locale);
    return {
      locale,
      dir: dirOf(locale),
      setLocale,
      t: (key, params) => translate(locale, key, params),
      formatDate: (d, opts = { year: "numeric", month: "short", day: "numeric" }) =>
        new Intl.DateTimeFormat(loc, opts).format(d),
      formatNumber: (n, opts) => new Intl.NumberFormat(loc, opts).format(n),
    };
  }, [locale, setLocale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside <I18nProvider>");
  return v;
}