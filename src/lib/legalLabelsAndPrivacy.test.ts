import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const rel = dir + '/' + name;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

const WEB_TERMS_AND_PRIVACY = 'src/pages/websiteLegalCopy.tsx';
const APPLE_LEGAL = ['src/lib/appStoreLegalCopy.ts', 'src/lib/appStoreLegal.ts'];

test('the $15.99 launch-price sentence is not in any Terms or Privacy copy', () => {
  for (const file of [WEB_TERMS_AND_PRIVACY, ...APPLE_LEGAL]) {
    const text = read(file);
    assert.doesNotMatch(text, /15\.99/, file);
    assert.doesNotMatch(text, /limited launch price/i, file);
    assert.doesNotMatch(text, /launch price/i, file);
  }
  // The rest of the pricing paragraph stays.
  assert.match(read(WEB_TERMS_AND_PRIVACY), /The price shown on the purchase page when you pay is the price you pay\./);
});

test('the label is "Terms of Use" everywhere, in every language, with no "Terms of Service" label left', () => {
  const sources = [
    ...walk('src/pages'),
    ...walk('src/components'),
    ...walk('src/lib'),
    ...walk('src/ios'),
    ...readdirSync(join(root, 'src/locales')).flatMap((name) =>
      name.endsWith('.json') ? ['src/locales/' + name] : walk('src/locales/' + name),
    ),
  ].filter((file) => /\.(tsx?|json)$/.test(file) && !/\.test\./.test(file));
  const banned = /Terms of Service|Términos del servicio|Condiciones del servicio|Termos de Serviço|Termos de Servico|サービス利用規約/;
  const leftovers = sources.filter((file) => banned.test(read(file)));
  assert.deepEqual(leftovers, []);

  const expected: Record<string, string> = {
    en: 'Terms of Use',
    'pt-BR': 'Termos de Uso',
    'es-419': 'Términos de uso',
    ja: '利用規約',
  };
  for (const [lang, label] of Object.entries(expected)) {
    for (const dir of [lang, 'ios-' + lang]) {
      const common = JSON.parse(read('src/locales/' + dir + '/common.json')) as Record<string, string>;
      assert.equal(common.termsOfService, label, dir + ' common:termsOfService');
      const ios = JSON.parse(read('src/locales/' + dir + '/ios.json')) as Record<string, string>;
      assert.equal(ios.termsOfUse, label, dir + ' ios:termsOfUse');
    }
  }
  assert.equal((JSON.parse(read('src/locales/site-en.json')) as Record<string, string>).terms, 'Terms of Use');
  assert.equal((JSON.parse(read('src/locales/site-ja.json')) as Record<string, string>).terms, '利用規約');
  assert.match(read('src/pages/Storefront.tsx'), /siteT\('Terms of Use'\)/);
  // The URL does not change.
  assert.match(read('src/components/SiteFooter.tsx'), /to="\/terms"/);
  assert.match(read('src/pages/termsOnMain.tsx'), /Terms of Use/);
});

test('the website Privacy Policy discloses Cloudflare Web Analytics; the app policy still says it has none', () => {
  const web = read(WEB_TERMS_AND_PRIVACY);
  const sentence = 'We count page visits on our Website with Cloudflare Web Analytics, which uses no cookies and collects no personal information.';
  assert.ok(web.includes(sentence), 'web Privacy sentence');
  assert.ok(web.includes('- Cloudflare Web Analytics: counts page visits to the Website. It uses no cookies and collects no personal information.'));
  // The website must not still claim it has no analytics.
  assert.doesNotMatch(web, /(?:do not use|does not include) advertising, tracking, or analytics/i);
  assert.doesNotMatch(web, /does not include analytics/i);
  assert.match(web, /We do not use advertising or analytics cookies/);

  const app = read('src/lib/appStoreLegalCopy.ts');
  assert.match(app, /we do not use advertising, tracking, or analytics software/);
  assert.match(app, /it does not include analytics or crash-reporting software of our own/);
  assert.doesNotMatch(app, /Cloudflare Web Analytics/);
});

test('the iPhone and iPad app never loads the Cloudflare Web Analytics beacon', () => {
  const beacon = /cloudflareinsights|beacon\.min\.js|data-cf-beacon/i;
  for (const file of ['ios-index.html', 'index.html']) {
    if (existsSync(join(root, file))) assert.doesNotMatch(read(file), beacon, file);
  }
  const sources = walk('src').filter(
    (file) => /\.(tsx?|html)$/.test(file) && !/\.test\./.test(file),
  );
  assert.deepEqual(sources.filter((file) => beacon.test(read(file))), []);
  assert.doesNotMatch(read('capacitor.config.ts'), beacon);
  assert.match(read('scripts/ios/banned-terms.mjs'), /Cloudflare Web Analytics beacon/);
});
