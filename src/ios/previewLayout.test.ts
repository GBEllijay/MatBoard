import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveEnglish } from '../i18n/resolveEnglish.ts';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function sliceTag(xml: string, tag: string): string {
  const start = xml.indexOf(`<${tag}`);
  const end = xml.indexOf(`</${tag}>`);
  assert.ok(start >= 0 && end > start, tag);
  return xml.slice(start, end);
}

function sliceBetween(text: string, startMark: string, endMark: string): string {
  const start = text.indexOf(startMark);
  const end = text.indexOf(endMark, start + startMark.length);
  assert.ok(start >= 0 && end > start, startMark);
  return text.slice(start, end);
}

test('the preview pill clears the live bout top bar and hides in fullscreen', () => {
  const css = read('./preview.css');
  const note = read('./IosPreviewNote.tsx');
  const match = read('../pages/MatchDisplay.tsx');
  const matchControl = read('../pages/MatchController.tsx');
  const rounds = read('../pages/Training.tsx');
  const roundsControl = read('../pages/TrainingController.tsx');

  assert.match(note, /if \(!readIosWhiteBuild\(\) \|\| unlocked\) return null/);
  assert.match(note, /to="\/buy"/);
  assert.match(note, /ios-preview-note--overlay/);

  assert.match(css, /top: calc\(0\.4rem \+ env\(safe-area-inset-top, 0px\)\)/);
  assert.match(
    css,
    /\.display \.ios-preview-note--overlay \{\s*top: auto;\s*bottom: calc\(0\.4rem \+ env\(safe-area-inset-bottom, 0px\)\);/s,
  );
  assert.match(css, /\.training \.ios-preview-note--overlay \{\s*max-width:/s);
  assert.doesNotMatch(css, /\.training \.ios-preview-note--overlay \{[^}]*bottom:/s);
  assert.match(css, /\.play--fs \.ios-preview-note--overlay \{\s*display: none;/s);
  assert.match(css, /\.display:not\(\.play--fs\):has\(\.ios-preview-note--overlay\) \{\s*padding-bottom:/s);
  assert.match(
    css,
    /html\.ios-white \.display--polished:not\(\.play--fs\):has\(\.ios-preview-note--overlay\) > \.skin-root\[data-skin\] \{\s*--preview-band: 3\.2rem;/s,
  );
  // Build 28: the skin background stays full-bleed under the pill; only the score rows keep clear.
  assert.doesNotMatch(
    css,
    /html\.ios-white \.display--polished:not\(\.play--fs\):has\(\.ios-preview-note--overlay\) > \.skin-root\[data-skin\] \{[^}]*bottom:/s,
  );
  // Controllers: the page scrolls ABOVE a docked chip band, so the chip never sits on a control.
  assert.match(css, /\.controller:has\(\.ios-preview-note--overlay\) \{\s*--preview-band: calc\(3\.9rem \+ var\(--safe-b, 0px\)\);\s*position: fixed;\s*inset: 0 0 var\(--preview-band\) 0;/s);
  assert.match(css, /\.controller \.ios-preview-note--overlay \{[^}]*bottom: 0;[^}]*height: var\(--preview-band\);[^}]*var\(--safe-b, 0px\)/s);

  for (const source of [match, matchControl, rounds, roundsControl]) {
    assert.match(source, /<IosPreviewNote overlay \/>/);
  }
  assert.match(match, /className=\{`display /);
  assert.match(match, /\.ios-preview-note/);
  assert.match(matchControl, /className=\{`controller /);
  assert.match(rounds, /className=\{`training /);
  assert.match(rounds, /\.ios-preview-note/);
  assert.match(roundsControl, /className=\{`controller training-control/);
});

test('the buy page keeps prices and legal links and hides product ids', () => {
  const source = read('./IosBuyPage.tsx');
  const buy = resolveEnglish(source);
  assert.match(buy, /Advantage Monthly is \{\{price\}\}/);
  assert.match(buy, /auto-renews unless you cancel at/);
  assert.match(buy, /least 24 hours before the end of the period/);
  assert.match(buy, /Payment is charged to your Apple ID/);
  assert.match(source, /href="https:\/\/apps\.apple\.com\/account\/subscriptions"/);
  assert.match(buy, /Manage subscriptions/);
  assert.equal(
    buy.includes('Advantage Unlock is {{price}} one time.'),
    true,
  );
  assert.match(source, /\$19\.99/);
  assert.match(source, /\$1\.99 per month/);
  assert.match(source, /\$19\.99 \/ \$1\.99 per month/);
  assert.match(buy, /Restore Purchases/);
  assert.match(buy, /Terms of Use/);
  assert.match(buy, /Privacy Policy/);
  assert.doesNotMatch(source, /Products \{IOS_WHITE/);
  assert.doesNotMatch(source, /com\.advantagebjjtimer/);
  assert.doesNotMatch(buy, /browser/i);
});

test('the StoreKit file is for the Debug run only', () => {
  const store = JSON.parse(read('../../ios/App/App/Advantage.storekit')) as {
    products: { productID: string; type: string; displayPrice: string }[];
    subscriptionGroups: {
      name: string;
      subscriptions: { productID: string; type: string; displayPrice: string; recurringSubscriptionPeriod: string }[];
    }[];
  };
  const unlock = store.products.find((item) => item.productID === 'com.advantagebjjtimer.unlock');
  assert.ok(unlock);
  assert.equal(unlock.type, 'NonConsumable');
  assert.equal(unlock.displayPrice, '19.99');
  const group = store.subscriptionGroups.find((item) => item.name === 'Advantage Monthly Access');
  assert.ok(group);
  assert.equal(group.subscriptions.length, 1);
  assert.equal(group.subscriptions[0].productID, 'com.advantagebjjtimer.monthly');
  assert.equal(group.subscriptions[0].type, 'RecurringSubscription');
  assert.equal(group.subscriptions[0].displayPrice, '1.99');
  assert.equal(group.subscriptions[0].recurringSubscriptionPeriod, 'P1M');

  const scheme = read('../../ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme');
  const launch = sliceTag(scheme, 'LaunchAction');
  const profile = sliceTag(scheme, 'ProfileAction');
  const archive = sliceTag(scheme, 'ArchiveAction');
  assert.match(launch, /buildConfiguration = "Debug"/);
  assert.match(launch, /identifier = "\.\.\/App\/Advantage\.storekit"/);
  assert.equal(/storekit/i.test(profile), false);
  assert.equal(/storekit/i.test(archive), false);
  assert.match(profile, /buildConfiguration = "Release"/);
  assert.match(archive, /buildConfiguration = "Release"/);

  const project = read('../../ios/App/App.xcodeproj/project.pbxproj');
  const resources = sliceBetween(
    project,
    '/* Begin PBXResourcesBuildPhase section */',
    '/* End PBXResourcesBuildPhase section */',
  );
  assert.equal(resources.includes('Advantage.storekit'), false);
  assert.match(project, /A11CE7C10000000100000001 \/\* Advantage\.storekit \*\//);
});
