const ACCENT: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
  c: 'ç',
  C: 'Ç',
  n: 'ñ',
  N: 'Ñ',
};

/** Preview-only stretch so layout can be checked before pt-BR copy exists. */
export function pseudolocalize(value: string): string {
  if (!value || value.includes('⟦')) return value;
  let out = '';
  for (const ch of value) out += ACCENT[ch] ?? ch;
  return `⟦${out}⟧`;
}
