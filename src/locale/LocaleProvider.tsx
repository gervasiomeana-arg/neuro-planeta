import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { translations } from './messages';

const languageLabels = { es: 'Español', en: 'English', fr: 'Français' } as const;
export type Locale = keyof typeof languageLabels;
const storageKey = 'np_interface_locale';

function supported(value: string | null): value is Locale {
  return value === 'es' || value === 'en' || value === 'fr';
}

function initialLocale(): Locale {
  const requested = new URLSearchParams(window.location.search).get('lang');
  if (supported(requested)) return requested;
  try {
    const saved = localStorage.getItem(storageKey);
    if (supported(saved)) return saved;
  } catch { /* The language selector still works without storage. */ }
  return 'es';
}

const LocaleContext = createContext({
  locale: 'es' as Locale,
  t: (text: string) => text,
  selectLocale: (_locale: Locale) => {},
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem(storageKey, locale); } catch { /* Optional preference. */ }
  }, [locale]);

  function selectLocale(next: Locale) {
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      window.history.replaceState(window.history.state, '', url);
    }
    setLocale(next);
  }

  function t(text: string) {
    return locale === 'es' ? text : translations[text]?.[locale === 'en' ? 0 : 1] ?? text;
  }

  return <LocaleContext.Provider value={{ locale, t, selectLocale }}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);

export function LanguageSelector() {
  const { locale, selectLocale, t } = useLocale();
  return <label className="flex items-center gap-2 text-sm font-semibold">
    <span>{t('Idioma')}</span>
    <select className="np-account-button" value={locale} onChange={event => {
      if (supported(event.target.value)) selectLocale(event.target.value);
    }}>
      {Object.entries(languageLabels).map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
    </select>
  </label>;
}
