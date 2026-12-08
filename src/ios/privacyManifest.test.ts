import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

type AccessedApi = { type: string; reasons: string[] };

/** Text between a matching pair of tags, so an inner reasons array is not the end of the list. */
function sliceBalanced(xml: string, from: number, open: string, close: string): string {
  const start = xml.indexOf(open, from);
  assert.ok(start >= 0, `missing ${open}`);
  let depth = 0;
  let i = start;
  while (i < xml.length) {
    if (xml.startsWith(open, i)) {
      depth += 1;
      i += open.length;
      continue;
    }
    if (xml.startsWith(close, i)) {
      depth -= 1;
      if (depth === 0) return xml.slice(start + open.length, i);
      i += close.length;
      continue;
    }
    i += 1;
  }
  assert.fail(`unbalanced ${open}`);
}

/** Entries inside NSPrivacyAccessedAPITypes. An empty array, a comment, or a swapped key fails. */
function accessedApis(xml: string): AccessedApi[] {
  const keyAt = xml.indexOf('<key>NSPrivacyAccessedAPITypes</key>');
  assert.ok(keyAt >= 0, 'NSPrivacyAccessedAPITypes is missing');
  const section = sliceBalanced(xml, keyAt, '<array>', '</array>');
  const dicts: string[] = [];
  let cursor = 0;
  while (section.indexOf('<dict>', cursor) >= 0) {
    const body = sliceBalanced(section, cursor, '<dict>', '</dict>');
    dicts.push(body);
    cursor = section.indexOf('<dict>', cursor) + '<dict>'.length + body.length + '</dict>'.length;
  }
  return dicts.map((body) => {
    const type = body.match(/<key>NSPrivacyAccessedAPIType<\/key>\s*<string>([^<]+)<\/string>/)?.[1] ?? '';
    const reasonsAt = body.indexOf('<key>NSPrivacyAccessedAPITypeReasons</key>');
    const reasonsBlock = reasonsAt >= 0 ? sliceBalanced(body, reasonsAt, '<array>', '</array>') : '';
    const reasons = [...reasonsBlock.matchAll(/<string>([^<]+)<\/string>/g)].map((item) => item[1]);
    return { type, reasons };
  });
}

test('the app privacy manifest declares UserDefaults reason CA92.1 and keeps the other entries', () => {
  const xml = read('../../ios/App/App/PrivacyInfo.xcprivacy');
  assert.match(xml, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(xml, /<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
  assert.match(xml, /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  const apis = accessedApis(xml);
  const defaults = apis.filter((entry) => entry.type === 'NSPrivacyAccessedAPICategoryUserDefaults');
  assert.equal(defaults.length, 1);
  assert.deepEqual(defaults[0].reasons, ['CA92.1']);
});

test('PrivacyInfo.xcprivacy is in the app target Copy Bundle Resources', () => {
  const project = read('../../ios/App/App.xcodeproj/project.pbxproj');
  const target = project.match(/\/\* App \*\/ = \{\s*isa = PBXNativeTarget;[\s\S]*?buildPhases = \(([\s\S]*?)\);/);
  assert.ok(target, 'App target is missing');
  const resourcesId = target[1].match(/([A-F0-9]{24}) \/\* Resources \*\//)?.[1];
  assert.ok(resourcesId, 'App target has no Resources build phase');
  const phase = project.match(new RegExp(`${resourcesId} /\\* Resources \\*/ = \\{[\\s\\S]*?files = \\(([\\s\\S]*?)\\);`));
  assert.ok(phase, 'Resources build phase is missing');
  const listed = phase[1].match(/([A-F0-9]{24}) \/\* PrivacyInfo\.xcprivacy in Resources \*\//);
  assert.ok(listed, 'PrivacyInfo.xcprivacy is not in Copy Bundle Resources');
  const buildFile = project.match(new RegExp(`${listed[1]} /\\* PrivacyInfo\\.xcprivacy in Resources \\*/ = \\{isa = PBXBuildFile; fileRef = ([A-F0-9]{24}) /\\* PrivacyInfo\\.xcprivacy \\*/`));
  assert.ok(buildFile, 'PrivacyInfo.xcprivacy resource does not point at the privacy file');
  assert.match(
    project,
    new RegExp(`${buildFile[1]} /\\* PrivacyInfo\\.xcprivacy \\*/ = \\{isa = PBXFileReference;[^}]*path = PrivacyInfo\\.xcprivacy;`),
  );
});
