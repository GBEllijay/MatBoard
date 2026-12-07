import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { resources } from './catalog.web.ts';
import { LANGUAGE_QUERY, LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES } from './config.ts';
import { explicitLanguage, matchDeviceLanguage } from './deviceLanguage.ts';
import { pseudolocalize } from './pseudo.ts';

const browser = typeof window !== 'undefined' && typeof document !== 'undefined';

const advantageQuery = {
  name: 'advantageQuery',
  lookup(): string | undefined {
    try {
      const value = new URLSearchParams(window.location.search).get(LANGUAGE_QUERY);
      return explicitLanguage(value) ?? undefined;
    } catch {
      return undefined;
    }
  },
};

const advantageStorage = {
  name: 'advantageStorage',
  lookup(): string | undefined {
    try {
      return explicitLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY)) ?? undefined;
    } catch {
      return undefined;
    }
  },
};

/** WKWebView and the browser both expose the preferred languages here. */
const advantageNavigator = {
  name: 'advantageNavigator',
  lookup(): string {
    const list =
      typeof navigator !== 'undefined' && navigator.languages && navigator.languages.length
        ? [...navigator.languages]
        : typeof navigator !== 'undefined' && navigator.language
          ? [navigator.language]
          : [];
    return matchDeviceLanguage(list);
  },
};

if (browser) {
  const detector = new LanguageDetector();
  detector.addDetector(advantageQuery);
  detector.addDetector(advantageStorage);
  detector.addDetector(advantageNavigator);
  i18n.use(detector);
}

const pseudo = {
  type: 'postProcessor' as const,
  name: 'pseudo',
  process(value: string, _key: string, _options: unknown, translator?: { language?: string }) {
    if (translator?.language !== 'pseudo') return value;
    return pseudolocalize(value);
  },
};

void i18n.use(initReactI18next).use(pseudo).init({
  resources,
  fallbackLng: {
    pseudo: ['en'],
    'pt-BR': ['en'],
    'es-ES': ['es-419', 'en'],
    'es-419': ['en'],
    ja: ['en'],
    default: ['en'],
  },
  supportedLngs: [...SUPPORTED_LANGUAGES],
  nonExplicitSupportedLngs: false,
  load: 'currentOnly',
  ns: Object.keys(resources.en),
  defaultNS: 'common',
  keySeparator: false,
  nsSeparator: ':',
  returnEmptyString: false,
  returnNull: false,
  interpolation: { escapeValue: false },
  postProcess: ['pseudo'],
  compatibilityJSON: 'v4',
  detection: {
    order: ['advantageQuery', 'advantageStorage', 'advantageNavigator'],
    caches: [],
  },
  react: { useSuspense: false },
  initImmediate: false,
  showSupportNotice: false,
});

export default i18n;
