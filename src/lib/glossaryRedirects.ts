/**
 * Glossary keys whose card id changed.
 *
 * Saved lessons, Technique Tree steps, and glossary links still store the old
 * id. Lookups send that id to the card that replaced it.
 *
 * pendulum-sweep was its own row and is now an alias of Flower sweep.
 * torreando-pass and ezekiel-choke changed spelling, so their keys changed.
 */
export const GLOSSARY_KEY_REDIRECTS: Readonly<Record<string, string>> = {
  'pendulum-sweep': 'flower-sweep',
  'torreando-pass': 'toureando-pass',
  'ezekiel-choke': 'ezequiel-choke',
};

export function isRetiredGlossaryKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(GLOSSARY_KEY_REDIRECTS, key);
}

export function canonicalGlossaryKey(key: string): string {
  return GLOSSARY_KEY_REDIRECTS[key] ?? key;
}

const ID_PREFIXES = ['gbase.', 'gslot.', 'gl.'] as const;

/** Rewrite a retired gbase, gslot, or gl id, or a bare key. Other strings stay put. */
export function canonicalGlossaryId(id: string): string {
  const raw = id.trim();
  for (const prefix of ID_PREFIXES) {
    if (!raw.startsWith(prefix)) continue;
    const next = GLOSSARY_KEY_REDIRECTS[raw.slice(prefix.length)];
    return next ? `${prefix}${next}` : raw;
  }
  return GLOSSARY_KEY_REDIRECTS[raw] ?? raw;
}
