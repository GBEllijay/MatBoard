/**
 * The Settings picker stays hidden until a real translation ships.
 * The device language is still applied. A saved picker choice overrides it.
 */
export const LANGUAGES_ENABLED = false;

export const LANGUAGE_QUERY = 'lang';

/** Saved Settings override. Written only by the picker. Read on every visit. */
export const LANGUAGE_STORAGE_KEY = 'advantage.language';

export const SUPPORTED_LANGUAGES = ['en', 'pt-BR', 'es-419', 'es-ES', 'ja', 'pseudo'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  return (
    value === 'en' ||
    value === 'pt-BR' ||
    value === 'es-419' ||
    value === 'es-ES' ||
    value === 'ja' ||
    value === 'pseudo'
  );
}

/** The switcher is hidden until translations ship, unless a preview query opts in. */
export function showLanguageSwitcher(): boolean {
  if (LANGUAGES_ENABLED) return true;
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).has(LANGUAGE_QUERY);
  } catch {
    return false;
  }
}

/** BCP 47 tag for <html lang>. Pseudo is an English preview, so the document stays en. */
export function htmlLang(lng: string | undefined): string {
  if (!lng) return 'en';
  const lower = lng.toLowerCase();
  if (lower === 'pt-br' || lower.startsWith('pt')) return 'pt-BR';
  if (lower === 'es-es' || lower.startsWith('es-es-')) return 'es-ES';
  if (lower === 'es-419' || lower.startsWith('es')) return 'es-419';
  if (lower === 'ja' || lower.startsWith('ja')) return 'ja';
  return 'en';
}
