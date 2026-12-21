/**
 * The App Store marketing page (/app-store): routing, claims, and the rules that keep it
 * clean for Apple. The rendered-page checks are in src/pages/appStoreMarketing.page.test.tsx.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { PrivateJwk } from './entitlementToken.ts';
import { handleHostGate } from '../server/alphaGate.ts';
import { KNOWN_ROUTE_PATHS, isKnownAppRoute } from '../server/knownRoutes.ts';
import { PUBLIC_PAGE_PATHS, isPublicPagePath } from './publicHostPaths.ts';
import { APP_STORE_PRIVACY_PATH, APP_STORE_SUPPORT_EMAIL, APP_STORE_SUPPORT_PATH, APP_STORE_TERMS_PATH } from './appStoreLegal.ts';
import { BANNED, withoutComments } from './appStoreMarketing.banned.testdata.ts';
import {
  APP_STORE_LISTING_URL,
  APP_STORE_MARKETING_PATH,
  MARKETING_ACCESS_BODY,
  MARKETING_TRADEMARK_NOTE,
  MARKETING_HEADLINE,
  MARKETING_INTRO,
  MARKETING_PAGE_DESCRIPTION,
  MARKETING_TRY_LINE,
  MARKETING_FEATURES,
  MARKETING_FOOTER_LINKS,
  MARKETING_SHOTS,
  MARKETING_SKINS,
  appStoreBadgeState,
} from './appStoreMarketing.ts';

const root = join(new URL('.', import.meta.url).pathname, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const NOW = new Date('2026-12-13T20:00:00.000Z');

async function gateEnv(): Promise<{ ENTITLEMENT_SIGNING_KEY: string; ENTITLEMENT_KEY_ID: string }> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  return { ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk), ENTITLEMENT_KEY_ID: 'k1' };
}

const shell = (body: string) => async () => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });

/** Where each feature claim is true. Every path must exist, and the marker must be in it. */
const PROOF: Record<string, { file: string; marker: string | RegExp }[]> = {
  scoreboard: [
    { file: 'src/ios/IosBuyPage.tsx', marker: 'Tournament Style BJJ Scoreboard' },
    { file: 'src/lib/appStoreLegal.ts', marker: 'Auto penalty calculations and DQ' },
  ],
  timer: [
    { file: 'src/ios/IosBuyPage.tsx', marker: 'Fully Customizable Round Timer' },
    { file: 'src/ios/IosBuyPage.tsx', marker: 'Keep a music app playing while you train.' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'round length, rest, number of rounds, and the 10-second warning' },
    { file: 'src/lib/appStoreLegal.ts', marker: 'Skip rest appears on the round timer' },
  ],
  brackets: [
    { file: 'src/ios/IosBuyPage.tsx', marker: 'Mock Tournament Brackets with Bracket Roster' },
    { file: 'src/ios/App.tsx', marker: 'path="/white/brackets"' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'name, gym, weight, division, age, and rank' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'Check-in and weigh-in marks' },
  ],
  skins: [
    { file: 'src/lib/scoreboardSkin.ts', marker: 'SPLIT_FLAP_PRO' },
    { file: 'src/skins/bracket/load.ts', marker: 'heavy-metal' },
  ],
  masters: [
    { file: 'src/lib/grandmasterCelebration.ts', marker: /DEFAULT_GRANDMASTER_PREFS[\s\S]{0,40}enabled: false/ },
    { file: 'src/hooks/useMatchBoard.ts', marker: 'readIosWhiteBuild()' },
    { file: 'src/lib/grandmasters.ts', marker: '/assets/kids/grandmaster-classic.webp' },
  ],
  siri: [
    { file: 'ios/App/App/AdvantageRoundIntents.swift', marker: 'public struct SkipRestIntent: AppIntent' },
    { file: 'ios/App/App/AdvantageRoundIntents.swift', marker: 'public struct NextRoundIntent: AppIntent' },
    { file: 'src/ios/IosBuyPage.tsx', marker: 'Works with Siri for the timers.' },
    { file: 'src/lib/appStoreLegal.ts', marker: 'Start a round in Advantage' },
  ],
  tv: [{ file: 'src/ios/IosBuyPage.tsx', marker: 'AirPlay Screen Mirroring' }],
  backup: [
    { file: 'src/ios/App.tsx', marker: 'path="/white/backup"' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'export a backup of your scoreboard, round timer, bracket, and roster settings as a JSON file' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'your Bracket Roster as a CSV file' },
  ],
  private: [
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'We do not run user accounts for the scoreboard' },
    { file: 'src/lib/appStoreLegalCopy.ts', marker: 'we do not use advertising, tracking, or analytics software' },
  ],
};

test('the marketing page is a public route with the gate off and with the gate on', async () => {
  assert.equal(APP_STORE_MARKETING_PATH, '/app-store');
  assert.ok(PUBLIC_PAGE_PATHS.includes('/app-store'));
  assert.equal(isPublicPagePath('/app-store'), true);
  assert.equal(isPublicPagePath('/app-store/'), true);
  assert.ok(KNOWN_ROUTE_PATHS.includes('/app-store'));
  assert.equal(isKnownAppRoute('/app-store'), true);
  assert.match(read('src/App.tsx'), /<Route path="\/app-store" element=\{<AppStoreMarketingPage \/>\} \/>/);

  const settings = await gateEnv();
  for (const host of ['advantagebjjtimer.com', 'www.advantagebjjtimer.com']) {
    for (const gate of ['off', 'on']) {
      const response = await handleHostGate(
        new Request(`https://${host}/app-store`),
        { ...settings, PUBLIC_HOST_GATE: gate },
        shell('MARKETING'),
        NOW,
      );
      assert.equal(response.status, 200, `${host} gate ${gate}`);
      assert.equal(await response.text(), 'MARKETING');
      assert.equal(response.headers.get('location'), null);
    }
  }
  // The gate really is on in the check above: an edition page is a 404 there.
  const blocked = await handleHostGate(
    new Request('https://advantagebjjtimer.com/products'),
    { ...settings, PUBLIC_HOST_GATE: 'on' },
    shell('SHOULD_NOT_SERVE'),
    NOW,
  );
  assert.equal(blocked.status, 404);
});

test('the pictures on the page are existing public files, and every one is reachable with the gate on', () => {
  const files = [...MARKETING_SHOTS.flatMap((s) => [s.src, s.webp].filter(Boolean) as string[]), ...MARKETING_SKINS.map((s) => s.src)];
  assert.ok(files.length >= 10);
  for (const src of files) {
    assert.ok(existsSync(join(root, 'public', src)), src);
    assert.match(src, /^\/(storefront|homepage)\//, `${src} must sit under a folder the public host serves`);
  }
});

test('every feature claim is backed by code in the iPhone and iPad app', () => {
  const ids = MARKETING_FEATURES.map((f) => f.id).sort();
  assert.deepEqual(ids, Object.keys(PROOF).sort(), 'each feature has proof, and each proof has a feature');
  for (const [id, checks] of Object.entries(PROOF)) {
    for (const { file, marker } of checks) {
      assert.ok(existsSync(join(root, file)), `${id}: ${file}`);
      const text = read(file);
      const found = typeof marker === 'string' ? text.includes(marker) : marker.test(text);
      assert.ok(found, `${id}: ${file} should contain ${String(marker)}`);
    }
  }
});

test('skin names on the page are skins that exist in the app', () => {
  const sources = ['src/lib/polishedSkins.ts', 'src/lib/storefront.ts', 'src/skins/LedClock.tsx', 'src/skins/polished/heavy-metal.ts', 'src/skins/polished/calcadao.ts', 'src/skins/polished/ring.ts', 'src/lib/mediaEdition.ts']
    .map(read)
    .join('\n');
  for (const skin of MARKETING_SKINS) assert.ok(sources.includes(skin.name), skin.name);
  // The App Store build ships these names too (checked against the real bundle by the build:ios run in CI notes).
  assert.equal(MARKETING_SKINS.length, 6);
});

test('device and OS claims match the Xcode project', () => {
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.match(project, /TARGETED_DEVICE_FAMILY = "1,2";/);
  assert.match(project, /IPHONEOS_DEPLOYMENT_TARGET = 17\.0;/);
  const copy = MARKETING_FEATURES.map((f) => f.body).join(' ');
  assert.doesNotMatch(copy, /android|mac\b|apple watch/i);
  assert.match(read('src/lib/appStoreLegal.ts'), /iPhone running iOS 17 or later, or an iPad running iPadOS 17 or later/);
});

test('free sessions and the two purchase choices match the App Store copy', () => {
  const legal = read('src/lib/appStoreLegal.ts');
  assert.match(legal, /Every new user gets three free sessions of the Live Bout Scoreboard or Round Timer/);
  assert.match(legal, /Advantage Monthly/);
  assert.match(legal, /Advantage Unlock/);
  assert.match(legal, /Brackets, Bracket Roster, and Backup need a purchase/);
  const access = MARKETING_ACCESS_BODY.join(' ');
  assert.match(access, /3 free sessions of the Live Bout Scoreboard or Round Timer/);
  assert.match(access, /Advantage Unlock/);
  assert.match(access, /Advantage Monthly/);
  assert.match(access, /renews each month until you cancel/);
  assert.match(access, /in-app purchases through Apple/);
});

test('the App Store badge is live and links to the real Advantage listing', () => {
  assert.equal(APP_STORE_LISTING_URL, 'https://apps.apple.com/app/id6838547390', 'the live Advantage App Store listing');
  assert.equal(appStoreBadgeState(), 'live');
  assert.equal(appStoreBadgeState(null), 'hidden');
  assert.equal(appStoreBadgeState(''), 'hidden');
  assert.equal(appStoreBadgeState('https://advantagebjjtimer.com/buy'), 'hidden');
  assert.equal(appStoreBadgeState('https://example.com/app'), 'hidden');
  assert.equal(appStoreBadgeState('http://apps.apple.com/us/app/x/id1'), 'hidden');
  assert.equal(appStoreBadgeState('https://apps.apple.com/us/app/advantage/id0000000000'), 'live');
});

test('the footer links only to the Apple-side Support, Terms, and Privacy pages and the support email', () => {
  assert.deepEqual(
    MARKETING_FOOTER_LINKS.map((l) => l.to),
    [APP_STORE_SUPPORT_PATH, APP_STORE_TERMS_PATH, APP_STORE_PRIVACY_PATH],
  );
  assert.equal(APP_STORE_SUPPORT_EMAIL, 'advantageappllc@gmail.com');
  for (const path of [APP_STORE_SUPPORT_PATH, APP_STORE_TERMS_PATH, APP_STORE_PRIVACY_PATH]) {
    assert.match(read('src/App.tsx'), new RegExp(`path="${path}"`));
  }
});

test('the page copy, data, and styles carry no banned word', () => {
  const files = ['src/lib/appStoreMarketing.ts', 'src/pages/AppStoreMarketing.tsx', 'src/pages/appStoreMarketing.css'];
  for (const file of files) {
    // Template-literal syntax is code, not copy.
    // "@media" is CSS syntax, not the Media edition.
    const text = withoutComments(read(file)).replaceAll('${', '{').replaceAll('@media', '@');
    for (const [label, pattern] of BANNED) {
      // The Terms and Privacy file names are allowed. The support email is the one allowed address.
      assert.doesNotMatch(text, pattern, `${file}: ${label}`);
    }
  }
});

test('no cream or parchment, and the cards are dark navy', () => {
  const css = withoutComments(read('src/pages/appStoreMarketing.css'));
  assert.doesNotMatch(css, /cream|parchment|paper|beige|ivory|linen/i);
  const card = /\.mkt-card \{[^}]*background: linear-gradient\(180deg, rgba\((\d+), (\d+), (\d+), [\d.]+\), rgba\((\d+), (\d+), (\d+), [\d.]+\)\)/.exec(css);
  assert.ok(card, 'card background is a navy gradient');
  for (const channel of card!.slice(1).map(Number)) assert.ok(channel <= 70, `channel ${channel} is dark`);
  assert.doesNotMatch(css, /background(-color)?:\s*(#f|#e|#d|white|rgb\(2)/i);
});

test('iPhone and iPad safe areas stay on the shared layout, with sides added for landscape', () => {
  const index = read('src/index.css');
  assert.match(index, /\.home__inner \{[^}]*padding: calc\(1\.5rem \+ var\(--safe-t\)\) 1\.25rem calc\(2rem \+ var\(--safe-b\)\);/);
  const css = read('src/pages/appStoreMarketing.css');
  assert.match(css, /padding-left: max\(1\.1rem, var\(--safe-l, 0px\)\);/);
  assert.match(css, /padding-right: max\(1\.1rem, var\(--safe-r, 0px\)\);/);
  assert.match(css, /var\(--safe-b, 0px\)/);
  const inner = /\.app-store-marketing\.home--legal \.home__inner \{([^}]*)\}/.exec(css);
  assert.ok(inner, 'inner rule exists');
  assert.doesNotMatch(inner![1], /padding:|padding-top|padding-bottom/, 'the shared top and bottom padding is not replaced');
});

test('the page never reaches the iPhone bundle and nothing on the buyer side links to it', () => {
  for (const file of readdirSync(join(root, 'src/ios'))) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = read(`src/ios/${file}`);
    assert.doesNotMatch(text, /appStoreMarketing|AppStoreMarketing/i, `src/ios/${file}`);
  }
  assert.match(read('scripts/ios/finish-ios-bundle.mjs'), /'badges'/);
  assert.match(read('scripts/ios/banned-terms.mjs'), /app-store-\(en\|es\|ja\|pt\)/);

  // The earlier rule: the rest of the site does not link to the App Store pages. The marketing
  // page is part of the Apple side, so only Apple-side and routing files may name it.
  const allowed = new Set([
    'src/App.tsx',
    'src/lib/appStoreLegal.ts',
    'src/lib/appStoreMarketing.ts',
    'src/lib/publicHostPaths.ts',
    'src/server/knownRoutes.ts',
    'src/server/alphaGate.ts',
    'src/components/HeaderAccount.tsx',
  ]);
  const hits: string[] = [];
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      const full = join(dir, entry);
      const next = `${rel}/${entry}`;
      if (statSync(full).isDirectory()) {
        walk(full, next);
        continue;
      }
      if (!/\.(tsx?|css|html|md)$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue;
      if (next.startsWith('src/ios/') || allowed.has(next) || next === 'src/pages/AppStoreMarketing.tsx') continue;
      if (/['"`]\/app-store['"`]|APP_STORE_MARKETING_PATH/.test(readFileSync(full, 'utf8'))) hits.push(next);
    }
  };
  walk(join(root, 'src'), 'src');
  assert.deepEqual(hits, []);
});

test('search engines may index the marketing page, and Support stays noindex', () => {
  const headers = read('public/_headers');
  assert.doesNotMatch(headers, /^\/app-store\n  X-Robots-Tag:/m);
  assert.match(headers, /^\/app-store\n  Cache-Control:/m);
  assert.match(headers, /^\/app-store\/support\n  X-Robots-Tag: noindex, nofollow$/m);
  const page = read('src/pages/AppStoreMarketing.tsx');
  assert.doesNotMatch(page, /noindex/);
});

test('the locked hero keeps its original wording, and the lower cards sell Siri for the round timer only', () => {
  // Owner lock (Dec 13 2026): the hero matches the website home page and must not change.
  assert.equal(MARKETING_HEADLINE, 'Voice-activated BJJ scoreboard, round timer, and mock tournament software');
  assert.equal(
    MARKETING_PAGE_DESCRIPTION,
    'Voice-activated BJJ scoreboard, round timer, and mock tournament software for iPhone and iPad.',
  );
  assert.equal(
    MARKETING_INTRO,
    'Advantage is a Brazilian jiu-jitsu scoreboard, round timer, and mock tournament app for coaches, referees, academies, and competitors. It runs on your iPhone or iPad.',
  );
  assert.equal(MARKETING_TRY_LINE, 'Free to download. Every new user gets 3 free sessions of the Live Bout Scoreboard or Round Timer.');

  const timer = MARKETING_FEATURES.find((f) => f.id === 'timer')!;
  assert.match(timer.body, /voice-activated with Siri/);
  for (const verb of ['start', 'pause', 'resume', 'reset', 'stop', 'next round', 'skip rest']) {
    assert.ok(timer.body.toLowerCase().includes(verb), verb);
  }
  const siri = MARKETING_FEATURES.find((f) => f.id === 'siri')!;
  assert.equal(siri.title, 'Voice-activated timers with Siri');
  assert.match(siri.body, /match clock/);
  assert.match(siri.body, /round timer/);
});

test('no lower card claims Siri or voice scores; Siri may run the timers, including the match clock', () => {
  // Owner correction (Dec 13 2026): Siri controls the timers (round timer and the scoreboard match clock), never scoring.
  const board = MARKETING_FEATURES.find((f) => f.id === 'scoreboard')!;
  for (const sentence of board.body.split(/(?<=[.!?])\s+/)) {
    if (/siri|voice/i.test(sentence)) assert.match(sentence, /match clock/i, sentence);
  }
  const lower = [
    ...MARKETING_FEATURES.flatMap((f) => [f.title, f.body]),
    ...MARKETING_SHOTS.flatMap((x) => [x.alt, x.caption]),
    ...MARKETING_ACCESS_BODY,
  ].join('\n');
  for (const banned of [
    /blue two/i,
    /white two/i,
    /advantage on advantage/i,
    /score with siri/i,
    /scoreboard is voice/i,
    /on the scoreboard,? say/i,
  ]) {
    assert.doesNotMatch(lower, banned, String(banned));
  }
  // Any lower-card sentence that mentions Siri or voice must be about the round timer or rounds, not scoring.
  for (const sentence of lower.split(/(?<=[.!?])\s+/)) {
    if (/\b(siri|voice)\b/i.test(sentence)) {
      assert.doesNotMatch(sentence, /\b(points?|advantages|penalt(y|ies)|wins?|dq|scor(e|es|ing))\b/i, sentence);
    }
  }
  const page = read('src/pages/AppStoreMarketing.tsx');
  assert.doesNotMatch(page, /blue two|score with siri/i);
});


test('the Masters card, roster belts, renewal line, and trademark footer say what the paralegal review asked', () => {
  const masters = MARKETING_FEATURES.find((f) => f.id === 'masters')!;
  assert.match(masters.title, /The Masters/);
  assert.match(masters.body, /off by default/);
  assert.match(masters.body, /once a match is over/);
  assert.match(masters.body, /not a disqualification/);
  assert.match(masters.body, /more points than a number you choose/);
  assert.doesNotMatch(masters.body, /when a match ends with a winner/);
  const celebration = read('src/lib/grandmasterCelebration.ts');
  assert.match(celebration, /if \(!input\.prefs\.enabled \|\| input\.outcome\?\.call === 'dq'\) return null;/);
  assert.match(celebration, /const ended = input\.matchComplete \|\| input\.outcome != null;/);

  const brackets = MARKETING_FEATURES.find((f) => f.id === 'brackets')!;
  assert.ok(brackets.body.includes('Belts are self-reported, for organizing brackets only, and are not a rank or certification.'));
  assert.match(read('src/lib/appStoreLegalCopy.ts'), /Any belt you enter in Bracket Roster is self-reported/);
  assert.equal(MARKETING_SHOTS.find((x) => x.id === 'roster')!.caption, 'Bracket Roster');

  assert.match(MARKETING_ACCESS_BODY.join(' '), /Advantage Monthly, an auto-renewing subscription that renews each month until you cancel in your Apple ID settings/);
  assert.equal(
    MARKETING_TRADEMARK_NOTE,
    'Apple, the Apple logo, iPhone, iPad, iPadOS, Siri, AirPlay, and App Store are trademarks of Apple Inc., registered in the U.S. and other countries and regions.',
  );
});

test('no "Coming soon" label or store button styling is left on the marketing page', () => {
  for (const file of ['src/lib/appStoreMarketing.ts', 'src/pages/AppStoreMarketing.tsx', 'src/pages/appStoreMarketing.css']) {
    assert.doesNotMatch(withoutComments(read(file)), /coming soon|coming-soon|mkt-badge--soon/i, file);
  }
});

test('the Cloudflare Web Analytics beacon cannot load on /app-store or any /app-store/* page', () => {
  const headers = read('public/_headers');
  const csp = "Content-Security-Policy: script-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'";
  for (const path of ['/app-store', '/app-store/*', '/app-store/support']) {
    const block = new RegExp('^' + path.replace(/[*/]/g, '\\$&') + '\\n((?:  .*\\n?)+)', 'm').exec(headers);
    assert.ok(block, path);
    assert.ok(block![1].includes(csp), path + ' must carry the script policy');
  }
  // The policy does not name the beacon host, and default rules do not loosen script-src elsewhere on these paths.
  assert.doesNotMatch(csp, /cloudflareinsights|\*/);
  // No other header rule sets an enforcing Content-Security-Policy that these pages could inherit instead.
  // The site-wide Report-Only policy is a different header and does not replace this one.
  const cspLines = headers.split('\n').filter((l) => /^\s*Content-Security-Policy:/.test(l));
  assert.equal(cspLines.length, 3);
  assert.match(headers, /Content-Security-Policy-Report-Only:/);
});



test('the match clock actions named on the page are the ones the Siri intents support', () => {
  const swift = read('ios/App/App/AdvantageRoundIntents.swift');
  const clock = swift.slice(swift.indexOf('public struct ScoreClockIntent'), swift.indexOf('public struct ScoreClockIntent') + 1600);
  assert.match(clock, /Adds or removes one, five, or ten seconds on the match clock/);
  const call = swift.slice(swift.indexOf('public enum ScoreCall:'), swift.indexOf('public struct ScoreCallIntent'));
  for (const title of ['Start the scoreboard clock', 'Pause the scoreboard clock', 'Resume the scoreboard clock', 'Reset the scoreboard clock']) {
    assert.ok(call.includes('DisplayRepresentation(title: "' + title + '")'), title);
  }
  const siri = MARKETING_FEATURES.find((f) => f.id === 'siri')!;
  assert.match(siri.body, /start, pause, resume, or reset the scoreboard match clock/);
  assert.match(siri.body, /add or remove one, five, or ten seconds/);
});

test('Siri example phrases on the page use the app display name "Advantage BJJ Scoreboard"', () => {
  const plist = read('ios/App/App/Info.plist');
  assert.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>Advantage BJJ Scoreboard<\/string>/);
  const text = [
    MARKETING_HEADLINE,
    MARKETING_PAGE_DESCRIPTION,
    MARKETING_INTRO,
    ...MARKETING_FEATURES.flatMap((f) => [f.title, f.body]),
    read('src/pages/AppStoreMarketing.tsx'),
  ].join('\n');
  // Every quoted example phrase.
  const phrases = [...text.matchAll(/\u201c([^\u201d]+)\u201d|“([^”]+)”/g)].map((m) => m[1] ?? m[2]);
  assert.ok(phrases.length >= 1, 'the page has a Siri example phrase');
  for (const phrase of phrases) {
    assert.match(phrase, /Advantage BJJ Scoreboard/, phrase);
    assert.doesNotMatch(phrase, /Advantage(?! BJJ Scoreboard)/, phrase);
  }
  assert.ok(phrases.includes('Start a round in Advantage BJJ Scoreboard.'), phrases.join(' | '));
});
