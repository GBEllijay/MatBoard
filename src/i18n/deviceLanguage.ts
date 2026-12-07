import { isSupportedLanguage, type SupportedLanguage } from './config.ts';

/** Languages the catalogs actually ship. Pseudo is a preview, never a device match. */
export type DeviceLanguage = 'en' | 'pt-BR' | 'es-419' | 'es-ES' | 'ja';

function normalized(value: string): string {
  return value.trim().replace(/_/g, '-').toLowerCase();
}

/**
 * Best catalog for one language tag.
 * pt and pt-* use pt-BR (the only Portuguese catalog).
 * es-ES (language es, region ES) uses the Spain override.
 * Every other es and es-* uses es-419.
 * ja and ja-* use ja. en and en-* use en.
 * Anything else is not a match.
 */
export function matchLanguageTag(tag: string): DeviceLanguage | null {
  const lower = normalized(tag);
  if (!lower || lower === 'pseudo') return null;
  if (lower === 'pt-br' || lower === 'pt' || lower.startsWith('pt-')) return 'pt-BR';
  if (lower === 'es-es' || lower.startsWith('es-es-')) return 'es-ES';
  if (lower === 'es-419' || lower === 'es' || lower.startsWith('es-')) return 'es-419';
  if (lower === 'ja' || lower.startsWith('ja-')) return 'ja';
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  return null;
}

/**
 * First supported match in navigator.languages order.
 * en-US stops at English. A later pt-BR does not override it.
 * An unsupported tag is skipped. No match at all is English.
 */
export function matchDeviceLanguage(languages: readonly string[]): DeviceLanguage {
  for (const tag of languages) {
    const match = matchLanguageTag(tag);
    if (match) return match;
  }
  return 'en';
}

/** A query or a saved Settings choice. Unknown values are not an override. */
export function explicitLanguage(value: string | null | undefined): SupportedLanguage | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/_/g, '-');
  if (isSupportedLanguage(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower === 'pseudo') return 'pseudo';
  return matchLanguageTag(trimmed);
}

/**
 * Query wins, then the saved override, then the device list.
 * The Settings picker is the only writer of the saved override.
 */
export function resolveLanguage(input: {
  query?: string | null;
  stored?: string | null;
  languages?: readonly string[];
}): SupportedLanguage {
  const query = explicitLanguage(input.query);
  if (query) return query;
  const stored = explicitLanguage(input.stored);
  if (stored) return stored;
  return matchDeviceLanguage(input.languages ?? []);
}
