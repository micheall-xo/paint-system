import * as React from 'react';
import { translations } from './translations';

type TranslationMap = Record<string, string>;

type CustomLanguage = {
  code: string;
  label: string;
  translations: TranslationMap;
};

type I18nContextValue = {
  language: string;
  languages: Array<{ code: string; label: string; custom?: boolean }>;
  setLanguage: (code: string) => void;
  addCustomLanguage: (language: CustomLanguage) => void;
  t: (key: string, fallback?: string) => string;
};

const I18nContext = React.createContext<I18nContextValue | undefined>(undefined);

const STORAGE_LANGUAGE_KEY = 'paint.language';
const STORAGE_CUSTOM_KEY = 'paint.customLanguages';

const rtlLanguages = new Set(['ar', 'he', 'fa', 'ur']);

const normalizeCode = (code: string) => code.trim();

const loadCustomLanguages = (): CustomLanguage[] => {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_CUSTOM_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as CustomLanguage[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((entry) => Boolean(entry?.code && entry?.label && entry?.translations));
  } catch {
    return [];
  }
};

const getBrowserLanguage = () => {
  if (typeof navigator === 'undefined') {
    return 'en';
  }
  const code = navigator.language || 'en';
  const base = code.split('-')[0];
  if (translations[base]) {
    return base;
  }
  return 'en';
};

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customLanguages, setCustomLanguages] = React.useState<CustomLanguage[]>(() => loadCustomLanguages());

  const [language, setLanguageState] = React.useState(() => {
    if (typeof window === 'undefined') {
      return 'en';
    }
    const stored = window.localStorage.getItem(STORAGE_LANGUAGE_KEY);
    if (stored) {
      return stored;
    }
    return getBrowserLanguage();
  });

  const availableLanguages = React.useMemo(() => {
    const builtIn = Object.keys(translations).map((code) => ({
      code,
      label: code.toUpperCase(),
      custom: false,
    }));
    const custom = customLanguages.map((lang) => ({
      code: lang.code,
      label: lang.label,
      custom: true,
    }));
    return [...builtIn, ...custom];
  }, [customLanguages]);

  const setLanguage = (code: string) => {
    const normalized = normalizeCode(code);
    setLanguageState(normalized);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_LANGUAGE_KEY, normalized);
    }
  };

  const addCustomLanguage = (newLanguage: CustomLanguage) => {
    const normalized = normalizeCode(newLanguage.code);
    const next: CustomLanguage = {
      code: normalized,
      label: newLanguage.label.trim() || normalized.toUpperCase(),
      translations: newLanguage.translations,
    };
    setCustomLanguages((prev) => {
      const filtered = prev.filter((lang) => lang.code !== normalized);
      const updated = [...filtered, next];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(updated));
      }
      return updated;
    });
    setLanguage(normalized);
  };

  const t = React.useCallback(
    (key: string, fallback?: string) => {
      const customTranslation = customLanguages.find((lang) => lang.code === language)?.translations;
      if (customTranslation && customTranslation[key]) {
        return customTranslation[key];
      }
      const pack = translations[language] || translations.en;
      if (pack && pack[key]) {
        return pack[key];
      }
      if (translations.en && translations.en[key]) {
        return translations.en[key];
      }
      return fallback ?? key;
    },
    [customLanguages, language]
  );

  React.useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    document.documentElement.lang = language;
    const base = language.split('-')[0];
    document.documentElement.dir = rtlLanguages.has(base) ? 'rtl' : 'ltr';
  }, [language]);

  const value = React.useMemo(
    () => ({
      language,
      languages: availableLanguages,
      setLanguage,
      addCustomLanguage,
      t,
    }),
    [language, availableLanguages, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => {
  const context = React.useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
};
