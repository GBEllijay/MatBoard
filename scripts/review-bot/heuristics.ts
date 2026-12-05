/**
 * Diff heuristics for the standing-rules review.
 * Notes only. Nothing here fails a check.
 */

export const COMMENT_MARKER = '<!-- standing-rules-review-bot -->';

export const MARKER_NAMES = {
  checklist: 'standing-rules-checklist',
  releaseChecklist: 'standing-rules-release-checklist',
  releaseReason: 'standing-rules-release-reason',
} as const;

const LED_WORK = '#ff3b30';
const LED_REST = '#fbbf24';
const LED_ALLOWED = new Set([LED_WORK, LED_REST]);
const NOTE_CAP = 40;

export type DiffLine = {
  kind: 'add' | 'del' | 'context';
  text: string;
  line: number;
};

export type DiffFile = {
  path: string;
  oldPath: string | null;
  hunks: { lines: DiffLine[] }[];
};

export type FindingKind =
  | 'stock-control'
  | 'system-font'
  | 'sf-symbol'
  | 'website-sync'
  | 'release-gate'
  | 'led-color'
  | 'backup';

export type Finding = {
  kind: FindingKind;
  path: string;
  line: number | null;
  note: string;
};

export type IosSource = { path: string; text: string };

export type WebsiteSource = { path: string; area: string; dir?: boolean };

/** Website files named in docs/IOS_SOURCE_OF_TRUTH.md. The doc wins if this list drifts. */
export const WEBSITE_SOURCES: WebsiteSource[] = [
  { path: 'src/pages/MatchController.tsx', area: 'Controller' },
  { path: 'src/pages/TrainingController.tsx', area: 'Controller' },
  { path: 'src/index.css', area: 'Controller' },
  { path: 'src/skins/whiteSkins.css', area: 'Controller' },
  { path: 'src/lib/trainingSkin.ts', area: 'Controller' },
  { path: 'src/pages/Training.tsx', area: 'Round timer skins' },
  { path: 'src/lib/trainingSkin.ts', area: 'Round timer skins' },
  { path: 'src/components/TimerSkinPicker.tsx', area: 'Round timer skins' },
  { path: 'src/components/SkinPicker.tsx', area: 'Round timer skins' },
  { path: 'src/components/PolishedTimer.tsx', area: 'Round timer skins' },
  { path: 'src/lib/polishedSkins.ts', area: 'Round timer skins' },
  { path: 'src/skins/polished/', area: 'Round timer skins', dir: true },
  { path: 'src/skins/whiteSkins.css', area: 'Round timer skins' },
  { path: 'src/skins/LedClock.tsx', area: 'LED Gym Wall Clock' },
  { path: 'src/skins/whiteSkins.css', area: 'LED Gym Wall Clock' },
  { path: 'src/pages/Training.tsx', area: 'LED Gym Wall Clock' },
  { path: 'src/lib/trainingSkin.ts', area: 'LED Gym Wall Clock' },
  { path: 'src/lib/scoreboardSkin.ts', area: 'Scoreboard skins' },
  { path: 'src/pages/MatchDisplay.tsx', area: 'Scoreboard skins' },
  { path: 'src/components/PolishedScoreboard.tsx', area: 'Scoreboard skins' },
  { path: 'src/components/ScoreboardSkinPicker.tsx', area: 'Scoreboard skins' },
  { path: 'src/components/ScoreboardSkinSwitcher.tsx', area: 'Scoreboard skins' },
  { path: 'src/lib/polishedSkins.ts', area: 'Scoreboard skins' },
  { path: 'src/skins/polished/', area: 'Scoreboard skins', dir: true },
  { path: 'src/lib/grandmasterCelebration.ts', area: 'Master Carlos grandmaster celebration' },
  { path: 'src/lib/grandmasters.ts', area: 'Master Carlos grandmaster celebration' },
  { path: 'src/components/GrandmasterCheer.tsx', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-classic.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-a.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-b.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-c.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-d.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'public/assets/kids/grandmaster-d-nod.webp', area: 'Master Carlos grandmaster celebration' },
  { path: 'src/pages/MatchDisplay.tsx', area: 'Master Carlos grandmaster celebration' },
  { path: 'src/components/KidsBracketChrome.tsx', area: 'Master Carlos grandmaster celebration' },
  { path: 'src/lib/easterEggs.ts', area: 'Easter eggs' },
  { path: 'src/lib/advantageWinEgg.ts', area: 'Easter eggs' },
  { path: 'src/components/AdvantageWinEgg.tsx', area: 'Easter eggs' },
  { path: 'src/pages/MatchDisplay.tsx', area: 'Easter eggs' },
  { path: 'src/lib/blueBeltCheer.ts', area: 'Easter eggs' },
  { path: 'src/pages/student/RankPage.tsx', area: 'Easter eggs' },
  { path: 'src/components/CoachUpdateInbox.tsx', area: 'Easter eggs' },
  { path: 'src/components/DqDisappointedPopup.tsx', area: 'Easter eggs' },
  { path: 'src/pages/BracketRoster.tsx', area: 'Bracket roster with belts' },
  { path: 'src/components/WhiteBeltPicker.tsx', area: 'Bracket roster with belts' },
  { path: 'src/lib/rosterStore.ts', area: 'Bracket roster with belts' },
  { path: 'src/lib/bracketRosterStore.ts', area: 'Bracket roster with belts' },
  { path: 'src/components/BracketRosterCard.tsx', area: 'Bracket roster with belts' },
  { path: 'src/lib/bracketSkins.ts', area: 'Bracket skins' },
  { path: 'src/components/BracketSkin.tsx', area: 'Bracket skins' },
  { path: 'src/skins/bracket/', area: 'Bracket skins', dir: true },
];

const SWIFT_HINTS: { test: RegExp; path: string }[] = [
  { test: /TrainingController/i, path: 'src/pages/TrainingController.tsx' },
  { test: /MatchController|LiveBout/i, path: 'src/pages/MatchController.tsx' },
  { test: /Led/i, path: 'src/skins/LedClock.tsx' },
  { test: /Scoreboard/i, path: 'src/pages/MatchDisplay.tsx' },
  { test: /Grandmaster/i, path: 'src/components/GrandmasterCheer.tsx' },
  { test: /Easter|AdvantageWin|BlueBelt|DqDisappointed/i, path: 'src/lib/easterEggs.ts' },
  { test: /Roster|Belt/i, path: 'src/pages/BracketRoster.tsx' },
  { test: /Bracket/i, path: 'src/lib/bracketSkins.ts' },
  { test: /Training|RoundTimer|Timer/i, path: 'src/pages/Training.tsx' },
  { test: /Controller/i, path: 'src/pages/MatchController.tsx' },
];

const STOCK_CONTROLS: { label: string; re: RegExp }[] = [
  { label: 'Form', re: /\bForm\s*[(<{]/ },
  { label: 'List', re: /\bList\s*[(<{]/ },
  { label: 'Toggle', re: /\bToggle\s*[(<{]/ },
  { label: 'Stepper', re: /\bStepper\s*[(<{]/ },
  { label: 'Picker', re: /\bPicker\s*[(<{]/ },
  { label: '.sheet', re: /\.sheet\s*[(<]/ },
  { label: '.alert', re: /\.alert\s*\(/ },
  { label: '.confirmationDialog', re: /\.confirmationDialog\s*\(/ },
  { label: 'NavigationStack', re: /\bNavigationStack\s*[(<{]/ },
];

const SYSTEM_FONTS: RegExp[] = [
  /\.system\s*\(\s*size\s*:/,
  /\bFont\.system\b/,
  /\.font\s*\(\s*\.(?:largeTitle|title2|title3|title|headline|subheadline|body|callout|footnote|caption2|caption)\b/,
];

const SF_SYMBOLS: RegExp[] = [
  /\bImage\s*\(\s*systemName\s*:/,
  /\bsystemImage\s*:/,
];

const STORAGE_KEY_SOURCE = "['\"]((?:matboard|advantage)\\.[A-Za-z0-9_.-]+)['\"]";

const RELEASE_CONTENT: { reason: string; re: RegExp }[] = [
  { reason: 'CURRENT_PROJECT_VERSION', re: /CURRENT_PROJECT_VERSION/ },
  { reason: 'MARKETING_VERSION', re: /MARKETING_VERSION/ },
  { reason: 'ExportOptions', re: /ExportOptions/i },
  { reason: 'altool', re: /\baltool\b/i },
  { reason: 'notarytool', re: /notarytool/i },
  { reason: 'StoreKit', re: /\bStoreKit\b/ },
  { reason: 'ProductIDs', re: /\bProductIDs?\b/i },
];

export function extractMarked(markdown: string, name: string): string {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const from = markdown.indexOf(start);
  const to = markdown.indexOf(end);
  if (from < 0 || to < 0 || to < from) {
    throw new Error(`Missing ${name} markers in review rules`);
  }
  return markdown.slice(from + start.length, to).trim();
}

export function areasFor(filePath: string): string[] {
  const areas: string[] = [];
  for (const source of WEBSITE_SOURCES) {
    const hit = source.dir ? filePath.startsWith(source.path) : filePath === source.path;
    if (hit && !areas.includes(source.area)) areas.push(source.area);
  }
  return areas;
}

export function likelyWebsiteSource(swiftPath: string): string | null {
  for (const hint of SWIFT_HINTS) {
    if (hint.test.test(swiftPath)) return hint.path;
  }
  return null;
}

export function iosFilesForWebsite(websitePath: string, iosIndex: IosSource[]): string[] {
  return iosIndex.filter((file) => file.text.includes(websitePath)).map((file) => file.path);
}

export function parseUnifiedDiff(diff: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | null = null;
  let hunk: { lines: DiffLine[] } | null = null;
  let newLine = 0;
  let oldLine = 0;

  for (const raw of diff.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
      const path = match ? match[2] : '';
      file = { path, oldPath: null, hunks: [] };
      files.push(file);
      hunk = null;
      continue;
    }
    if (!file) continue;
    if (line.startsWith('rename from ')) {
      file.oldPath = line.slice('rename from '.length).trim();
      continue;
    }
    if (line.startsWith('--- ')) {
      const path = line.slice(4).replace(/^a\//, '');
      if (path !== '/dev/null') file.oldPath = path;
      continue;
    }
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '');
      if (path !== '/dev/null') file.path = path;
      continue;
    }
    const hunkMatch = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunkMatch) {
      oldLine = Number(hunkMatch[1]);
      newLine = Number(hunkMatch[2]);
      hunk = { lines: [] };
      file.hunks.push(hunk);
      continue;
    }
    if (!hunk) continue;
    if (line.startsWith('+')) {
      hunk.lines.push({ kind: 'add', text: line.slice(1), line: newLine });
      newLine += 1;
      continue;
    }
    if (line.startsWith('-')) {
      hunk.lines.push({ kind: 'del', text: line.slice(1), line: oldLine });
      oldLine += 1;
      continue;
    }
    if (line.startsWith('\\')) continue;
    const text = line.startsWith(' ') ? line.slice(1) : line;
    hunk.lines.push({ kind: 'context', text, line: newLine });
    oldLine += 1;
    newLine += 1;
  }

  return files.filter((entry) => entry.path && entry.path !== '/dev/null');
}

export function reviewDiff(files: DiffFile[], options?: { iosIndex?: IosSource[] }): Finding[] {
  const iosIndex = options?.iosIndex ?? [];
  const findings: Finding[] = [];
  const backupTouched = files.some((file) => isBackupChange(file.path) || (file.oldPath ? isBackupChange(file.oldPath) : false));
  const removedKeys = new Set<string>();
  for (const file of files) {
    for (const line of changedLines(file, 'del')) {
      for (const key of keysIn(line.text)) removedKeys.add(key);
    }
  }

  for (const file of files) {
    const paths = [file.path, file.oldPath].filter((path): path is string => Boolean(path));
    findings.push(...swiftNotes(file));
    for (const path of paths) {
      const areas = areasFor(path);
      if (areas.length === 0) continue;
      const ios = iosFilesForWebsite(path, iosIndex);
      const mapped = ios.length
        ? `ios-native files that mention this source: ${ios.map((item) => `\`${item}\``).join(', ')}.`
        : 'No ios-native file is mapped for this source yet.';
      findings.push({
        kind: 'website-sync',
        path,
        line: null,
        note: `Website source changed (${areas.join(', ')}). The iPhone app has to be updated to match. ${mapped}`,
      });
    }
    findings.push(...ledNotes(file));
    const release = releaseNote(file);
    if (release) findings.push(release);
    if (!backupTouched) findings.push(...backupNotes(file, removedKeys));
  }

  return dedupe(findings).sort(byLocation);
}

export function renderComment(input: {
  findings: Finding[];
  checklist: string;
  releaseChecklist: string;
  releaseReason: string;
  base: string;
  head: string;
}): string {
  const shown = input.findings.slice(0, NOTE_CAP);
  const hidden = input.findings.length - shown.length;
  const notes = shown.length
    ? shown.map((finding) => `- ${where(finding)} — ${finding.note}`).join('\n')
    : 'No heuristic notes on this diff.';
  const extra = hidden > 0
    ? `\n\n${hidden} more notes were left out of this comment so it stays readable. The same heuristics ran on the full diff.`
    : '';
  const releaseFindings = input.findings.filter((finding) => finding.kind === 'release-gate');
  const releaseBlock = releaseFindings.length
    ? [
        '',
        '### Before any TestFlight/App Store upload',
        '',
        'This diff touches release or purchase plumbing:',
        '',
        ...releaseFindings.map((finding) => `- ${where(finding)} — ${finding.note}`),
        '',
        input.releaseChecklist.trim(),
        '',
      ].join('\n')
    : '';

  return [
    COMMENT_MARKER,
    '',
    '## Standing rules review',
    '',
    'Notes only. This comment does not block a merge, and this check is not a required check.',
    '',
    `Compared \`${input.base}\`...\`${input.head}\`.`,
    '',
    '### Release gate',
    '',
    input.releaseReason.trim(),
    releaseBlock,
    '### Notes on this diff',
    '',
    notes + extra,
    '',
    '### Checklist',
    '',
    'Tick these by hand. The bot leaves them unchecked.',
    '',
    input.checklist.trim(),
    '',
    'Source: `docs/review-bot/REVIEW_RULES.md`.',
    '',
  ].join('\n');
}

function where(finding: Finding): string {
  return finding.line == null ? `\`${finding.path}\`` : `\`${finding.path}:${finding.line}\``;
}

function byLocation(a: Finding, b: Finding): number {
  if (a.path !== b.path) return a.path < b.path ? -1 : 1;
  return (a.line ?? 0) - (b.line ?? 0);
}

function dedupe(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const finding of findings) {
    const key = `${finding.kind}\0${finding.path}\0${finding.line ?? ''}\0${finding.note}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finding);
  }
  return out;
}

function swiftNotes(file: DiffFile): Finding[] {
  if (!isIosSwift(file.path)) return [];
  const notes: Finding[] = [];
  for (const line of changedLines(file, 'add')) {
    if (isCommentLine(line.text)) continue;
    for (const control of STOCK_CONTROLS) {
      if (!control.re.test(line.text)) continue;
      notes.push({
        kind: 'stock-control',
        path: file.path,
        line: line.line,
        note: `New stock SwiftUI \`${control.label}\`. ${compareWithWebsite(file.path)} Stock Form, List, Toggle, Stepper, Picker, .sheet, .alert, .confirmationDialog, and default NavigationStack chrome should stay off designed screens.`,
      });
    }
    if (SYSTEM_FONTS.some((pattern) => pattern.test(line.text))) {
      notes.push({
        kind: 'system-font',
        path: file.path,
        line: line.line,
        note: `New system font. The website uses a designed face where it drew one, and the LED clock never uses the iPhone system font. ${compareWithWebsite(file.path)}`,
      });
    }
    if (SF_SYMBOLS.some((pattern) => pattern.test(line.text))) {
      notes.push({
        kind: 'sf-symbol',
        path: file.path,
        line: line.line,
        note: `New SF Symbol. If this stands in for drawn art, compare it with the designed asset on the website. ${compareWithWebsite(file.path)}`,
      });
    }
  }
  return notes;
}

function compareWithWebsite(swiftPath: string): string {
  const hint = likelyWebsiteSource(swiftPath);
  if (!hint) {
    return 'Compare it with the mapped website source in `docs/IOS_SOURCE_OF_TRUTH.md`.';
  }
  return `Compare it with the mapped website source (likely \`${hint}\`; confirm in \`docs/IOS_SOURCE_OF_TRUTH.md\`).`;
}

function ledNotes(file: DiffFile): Finding[] {
  // Fixtures in this bot quote the colors on purpose. They are not the clock.
  if (isBotPath(file.path) || /\.test\.(ts|tsx|js|mjs)$/.test(file.path) || file.path.endsWith('.md') || file.path.endsWith('.mdc')) {
    return [];
  }
  const notes: Finding[] = [];
  const dedicated = isDedicatedLedFile(file.path);
  for (const hunk of file.hunks) {
    const removedAllowed = hunk.lines
      .filter((line) => line.kind === 'del' && !isCommentLine(line.text) && (dedicated || lineLooksLed(line.text)))
      .flatMap((line) => hexes(line.text))
      .filter((hex) => LED_ALLOWED.has(hex));
    for (const line of hunk.lines) {
      if (line.kind !== 'add' || isCommentLine(line.text)) continue;
      const interesting = dedicated || lineLooksLed(line.text) || (removedAllowed.length > 0 && lineLooksLikeColor(line.text));
      if (!interesting) continue;
      for (const hex of hexes(line.text)) {
        if (LED_ALLOWED.has(hex)) continue;
        if (!(dedicated || lineLooksLed(line.text) || lineLooksLikeColor(line.text))) continue;
        notes.push({
          kind: 'led-color',
          path: file.path,
          line: line.line,
          note: `LED color \`${hex}\` is outside the website pair. Work rounds stay \`${LED_WORK}\`, rest stays \`${LED_REST}\`, and unlit segments stay dim. A work round stays red.`,
        });
      }
    }
  }
  return notes;
}

function releaseNote(file: DiffFile): Finding | null {
  if (!considersRelease(file.path)) return null;
  const reasons = new Set<string>(pathReasons(file.path));
  let lineNo: number | null = null;
  for (const line of changedLines(file, 'both')) {
    if (isCommentLine(line.text)) continue;
    for (const rule of RELEASE_CONTENT) {
      if (!rule.re.test(line.text)) continue;
      reasons.add(rule.reason);
      if (lineNo == null) lineNo = line.line;
    }
    if (lineNo == null && reasons.size > 0) lineNo = line.line;
  }
  if (reasons.size === 0) return null;
  const ordered = [...reasons];
  return {
    kind: 'release-gate',
    path: file.path,
    line: lineNo,
    note: `Release or purchase plumbing changed (${ordered.join(', ')}). Nothing ships unless it looks and works like the website.`,
  };
}

function backupNotes(file: DiffFile, removedKeys: Set<string>): Finding[] {
  if (!scansForSavedData(file.path)) return [];
  const notes: Finding[] = [];
  const seenKeys = new Set<string>();
  for (const line of changedLines(file, 'add')) {
    if (isCommentLine(line.text)) continue;
    const keys = keysIn(line.text).filter((key) => !removedKeys.has(key));
    if (keys.length > 0) {
      for (const key of keys) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        notes.push({
          kind: 'backup',
          path: file.path,
          line: line.line,
          note: `New saved-data key \`${key}\` and this diff does not change a backup export/import file. The owner rule in \`src/lib/backup/registry.ts\` and \`docs/export-packets.md\` puts every new piece of saved data into the matching edition's backup, or marks it excluded with a reason. Heuristic only.`,
        });
      }
      continue;
    }
    const api = storageApi(file.path, line.text);
    if (!api) continue;
    notes.push({
      kind: 'backup',
      path: file.path,
      line: line.line,
      note: `New on-device storage (\`${api}\`) and this diff does not change a backup export/import file. If this is saved user data, cover it in export and import. Heuristic only.`,
    });
  }
  return notes;
}

function storageApi(path: string, text: string): string | null {
  if (!path.endsWith('.swift')) return null;
  if (/@AppStorage\b/.test(text)) return '@AppStorage';
  if (/UserDefaults\.standard\.set\b/.test(text)) return 'UserDefaults.standard.set';
  if (/\bSwiftData\b/.test(text)) return 'SwiftData';
  if (/@Model\b/.test(text)) return '@Model';
  return null;
}

function keysIn(text: string): string[] {
  return [...text.matchAll(new RegExp(STORAGE_KEY_SOURCE, 'g'))].map((match) => match[1]);
}

function changedLines(file: DiffFile, side: 'add' | 'del' | 'both'): DiffLine[] {
  return file.hunks.flatMap((hunk) => hunk.lines.filter((line) => {
    if (line.kind === 'context') return false;
    if (side === 'both') return true;
    return line.kind === side;
  }));
}

function pathReasons(path: string): string[] {
  const reasons: string[] = [];
  if (/ExportOptions/i.test(path)) reasons.push('ExportOptions');
  if (/\/fastlane\/|\/Fastfile$|\/Appfile$|\/Matchfile$/i.test(path)) reasons.push('fastlane');
  if (isUploadScript(path)) reasons.push('upload script');
  if (/StoreKit/i.test(path)) reasons.push('StoreKit');
  if (/ProductIDs?/i.test(path)) reasons.push('ProductIDs');
  if (/altool/i.test(path)) reasons.push('altool');
  if (/notarytool/i.test(path)) reasons.push('notarytool');
  return reasons;
}

function isUploadScript(path: string): boolean {
  const base = path.split('/').pop() || '';
  const script = /\.(sh|bash|zsh|rb|py)$/i.test(base);
  if (!script) return false;
  return /upload|testflight|notarytool|altool|app-store|appstore/i.test(path);
}

function considersRelease(path: string): boolean {
  if (isBotPath(path)) return false;
  if (path.endsWith('.md') || path.endsWith('.mdc')) return false;
  if (/\.test\.(ts|tsx|js|mjs)$/.test(path)) return false;
  return true;
}

function scansForSavedData(path: string): boolean {
  if (isBotPath(path) || isBackupChange(path)) return false;
  if (/\.test\.(ts|tsx|js|mjs)$/.test(path)) return false;
  return path.startsWith('src/') || path.startsWith('ios-native/');
}

function isBackupChange(path: string): boolean {
  if (/\.test\.(ts|tsx|js|mjs)$/.test(path)) return false;
  if (path.startsWith('src/lib/backup/')) return true;
  if (path === 'docs/export-packets.md') return true;
  return /backup/i.test(path) && /\.(ts|tsx|js|mjs|swift)$/.test(path);
}

function isBotPath(path: string): boolean {
  return path.startsWith('scripts/review-bot/')
    || path.startsWith('docs/review-bot/')
    || path === '.github/workflows/standing-rules-review.yml';
}

function isIosSwift(path: string): boolean {
  return path.startsWith('ios-native/') && path.endsWith('.swift');
}

function isDedicatedLedFile(path: string): boolean {
  return /LedClock|LED_GYM|LedGym|led-clock|led_clock/i.test(path);
}

function lineLooksLed(text: string): boolean {
  return /wt-led|led-seg|LedClock|LED_GYM|seven-segment|unlit|trainingUsesLedClock/i.test(text);
}

function lineLooksLikeColor(text: string): boolean {
  return /color|fill|foreground|tint|hex|uiColor|stroke|work|rest|break|amber|segment/i.test(text);
}

function hexes(text: string): string[] {
  return [...text.matchAll(/#([0-9a-fA-F]{6})\b/g)].map((match) => `#${match[1].toLowerCase()}`);
}

function isCommentLine(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*/') || trimmed.startsWith('* ');
}
