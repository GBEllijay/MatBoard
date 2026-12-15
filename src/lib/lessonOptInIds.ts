/** Glossary term ids kept on a lesson plan (chosen / skipped). Tiny and import-free so the plan store can use it. */

/** Most chosen (or skipped) term ids kept on one lesson plan. */
export const LESSON_OPT_IN_MAX = 200;
export const LESSON_OPT_IN_ID_PATTERN = /^gbase\.[a-z0-9-]{1,100}$/;

/** A list of card ids: only real card ids, no repeats, capped. */
export function cleanOptInIds(value: readonly unknown[] | undefined): string[] {
  const out: string[] = [];
  for (const row of value ?? []) {
    const id = typeof row === 'string' ? row.trim() : '';
    if (LESSON_OPT_IN_ID_PATTERN.test(id) && !out.includes(id) && out.length < LESSON_OPT_IN_MAX) out.push(id);
  }
  return out;
}
