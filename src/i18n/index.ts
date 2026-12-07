import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { resources } from './catalog.web.ts';
import { LANGUAGES_ENABLED, LANGUAGE_QUERY, LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES } from './config.ts';
import { pseudolocalize } from './pseudo.ts';

const browser = typeof window !== 'undefined' && typeof document !== 'undefined';

if (browser) i18n.use(LanguageDetector);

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
    order: LANGUAGES_ENABLED ? ['querystring', 'localStorage'] : ['querystring'],
    lookupQuerystring: LANGUAGE_QUERY,
    lookupLocalStorage: LANGUAGE_STORAGE_KEY,
    caches: LANGUAGES_ENABLED ? ['localStorage'] : [],
  },
  react: { useSuspense: false },
  initImmediate: false,
  showSupportNotice: false,
});

export default i18n;
