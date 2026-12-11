import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { DND_IPHONE_ANSWER, DND_LANGUAGES, DND_QUESTION, DND_WEBSITE_ANSWER } from '../lib/doNotDisturbFaq.testdata.ts';
import {
  ABOUT_ANSWER,
  ABOUT_BANNED,
  ABOUT_OLD_ANSWER_EN,
  ABOUT_QUESTION,
  ROSTER_ANSWER,
  ROSTER_BANNED,
  ROSTER_OLD_ANSWER_EN,
  ROSTER_QUESTION,
} from '../lib/appStoreFaqAbout.testdata.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const bundle = join(root, 'dist-ios');

function bundleScripts(dir: string): string {
  const parts: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) parts.push(bundleScripts(full));
    else if (entry.name.endsWith('.js')) parts.push(readFileSync(full, 'utf8'));
  }
  return parts.join('\n');
}

test(
  'the built iOS White bundle carries the iPhone Do Not Disturb FAQ in all five languages and not the website version',
  { skip: existsSync(bundle) ? false : 'dist-ios is missing; run npm run build:ios' },
  () => {
    const js = bundleScripts(bundle);
    assert.match(js, /\/app-store\/faq/);
    assert.match(js, /appStoreFaqDoNotDisturbQ/);
    assert.match(js, /appStoreFaqDoNotDisturbA/);
    for (const lang of DND_LANGUAGES) {
      assert.ok(js.includes(DND_QUESTION[lang]), `${lang} question`);
      assert.ok(js.includes(DND_IPHONE_ANSWER[lang]), `${lang} iPhone answer`);
      assert.equal(js.includes(DND_WEBSITE_ANSWER[lang]), false, `${lang} website answer must stay off the iPhone`);
    }
    assert.equal(js.includes('faqdo-not-disturb'), false);
  },
);

test(
  'the built iOS White bundle carries the corrected App Store FAQ 1 and 14 in all five languages, with none of the removed topics',
  { skip: existsSync(bundle) ? false : 'dist-ios is missing; run npm run build:ios' },
  () => {
    const js = bundleScripts(bundle);
    for (const lang of DND_LANGUAGES) {
      assert.ok(js.includes(ABOUT_QUESTION[lang]), `${lang} question 1`);
      assert.ok(js.includes(ABOUT_ANSWER[lang]), `${lang} question 1 answer`);
      assert.ok(js.includes(ROSTER_QUESTION[lang]), `${lang} question 14`);
      assert.ok(js.includes(ROSTER_ANSWER[lang]), `${lang} question 14 answer`);
      assert.doesNotMatch(ABOUT_ANSWER[lang], ABOUT_BANNED, lang);
      assert.doesNotMatch(`${ROSTER_QUESTION[lang]}\n${ROSTER_ANSWER[lang]}`, ROSTER_BANNED, lang);
    }
    assert.equal(js.includes(ABOUT_OLD_ANSWER_EN), false, 'the old JSON roster wording is gone');
    assert.equal(js.includes(ROSTER_OLD_ANSWER_EN.slice(0, 80)), false, 'the old question 14 wording is gone');
    assert.equal(js.includes('Where are my competitor lists stored?'), false, 'the old question 14 heading is gone');
  },
);
