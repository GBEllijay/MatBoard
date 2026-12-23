#!/usr/bin/env bash
# Fail when the built White iOS web bundle still contains other editions.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DIR="${1:-$ROOT/dist-ios}"
python3 - "$DIR" <<'PY'
import os, re, sys
root = sys.argv[1]
if not os.path.isdir(root):
    print(f'missing iOS web bundle: {root}', file=sys.stderr)
    print('run: npm run build:ios', file=sys.stderr)
    sys.exit(1)

# DOM paste data, font vertical metrics, and video alpha-channel checks share
# letters with edition words. They are not Student, Instructor, Pro, or alpha-login copy.
allow = ('clipboardData', 'vAlphabetic', 'v-alphabetic', 'preserveAlpha', 'canPlayAlpha')
patterns = [
    ('Student Edition', re.compile(r'Student Edition', re.I)),
    ('Instructor', re.compile(r'Instructor', re.I)),
    ('Pro Plus Cloud', re.compile(r'Pro Plus Cloud', re.I)),
    ('coach', re.compile(r'coach', re.I)),
    ('roster card', re.compile(r'roster card', re.I)),
    ('clipboard', re.compile(r'clipboard', re.I)),
    ('gym events', re.compile(r'gym events', re.I)),
    ('alpha', re.compile(r'alpha', re.I)),
    ('stripe checkout', re.compile(r'checkout\.stripe\.com|api\.stripe\.com', re.I)),
    ('font CDN', re.compile(r'fonts\.googleapis\.com|fonts\.gstatic\.com', re.I)),
    ('gym cloud client', re.compile(r'/api/gym/cloud')),
    ('gym inbox client', re.compile(r'/api/gym/inbox')),
    ('emailLogin', re.compile(r'emailLogin')),
    ('entitlementRefresh', re.compile(r'entitlementRefresh')),
    ('student roster', re.compile(r'student-roster|studentRosterCards|Student Roster')),
    ('gym events', re.compile(r'gymEventLog|gymEvents|matboard\.gymEvents')),
    # The app is out, so store "coming soon" copy reads as unfinished. The website keeps its own.
    ('coming soon', re.compile(r'coming soon', re.I)),
    ('em breve', re.compile(r'\bem breve\b', re.I)),
    ('muy pronto', re.compile(r'muy pronto', re.I)),
    ('近日公開', re.compile(r'近日公開|\\u8fd1\\u65e5\\u516c\\u958b', re.I)),
]
text_ext = {'.js', '.css', '.html', '.json', '.svg', '.txt', '.webmanifest', '.xml', '.map'}
path_re = re.compile(r'coach|instructor|student-edition|clipboard|pro-plus|pro-console|(^|/)student(/|$)|/alpha', re.I)
hits = []
files = 0
bytes_total = 0
js_parts = []
text_parts = []
for dirpath, _, names in os.walk(root):
    for name in names:
        full = os.path.join(dirpath, name)
        rel = os.path.relpath(full, root)
        bytes_total += os.path.getsize(full)
        files += 1
        if path_re.search(rel.replace('\\', '/')):
            hits.append(f'path {rel}')
        ext = os.path.splitext(name)[1].lower()
        if ext not in text_ext:
            continue
        try:
            text = open(full, 'r', encoding='utf-8', errors='replace').read()
        except OSError as error:
            hits.append(f'read {rel}: {error}')
            continue
        for token in allow:
            text = text.replace(token, '')
        if ext == '.js':
            js_parts.append(text)
        text_parts.append(text)
        for label, pattern in patterns:
            match = pattern.search(text)
            if not match:
                continue
            line = text[:match.start()].count('\n') + 1
            hits.append(f'{rel}:{line}: {label}: {match.group(0)}')

required = [
    'index.html',
    os.path.join('fonts', 'Inter-Regular.ttf'),
    os.path.join('fonts', 'Inter-Bold.ttf'),
    os.path.join('samples', 'bracket-roster-sample.csv'),
]
for relative in required:
    if not os.path.isfile(os.path.join(root, relative)):
        hits.append(f'missing {relative}')
for forbidden in ('sw.js', 'manifest.webmanifest'):
    if os.path.isfile(os.path.join(root, forbidden)):
        hits.append(f'unexpected {forbidden}')

# Cue files are not images, so the asset walk does not require them. A stubbed
# audio module also drops the URL strings from the scripts.
for relative in ('sounds/combate.mp3', 'sounds/parou-stop-gaming-mic.mp3'):
    full = os.path.join(root, relative)
    if not os.path.isfile(full) or os.path.getsize(full) < 1000:
        hits.append(f'missing or tiny {relative}')
blob = '\n'.join(js_parts)
for marker in ('sounds/combate.mp3', 'sounds/parou-stop-gaming-mic.mp3', 'AudioContext', 'matboard.audio.v1'):
    if marker not in blob:
        hits.append(f'audio module missing {marker}')

voice_markers = (
    'scratch that',
    'no wake word',
    'blue three',
    'timer plus',
    'blue minus',
)
voice_text = '\n'.join(text_parts)
# The Android (Google Play) bundle deliberately ships the website voice commands
# (owner, Dec 19 2026). scripts/android/build-android.mjs sets this flag; the iOS
# build never does, so the iPhone bundle is still checked for scoreboard voice copy.
android_voice = os.environ.get('ADVANTAGE_ANDROID_VOICE_BUNDLE') == '1'
for marker in voice_markers:
    if not android_voice and marker in voice_text:
        hits.append(f'scoreboard voice copy in iOS bundle: {marker}')

print(f'bundle files: {files}')
print(f'bundle bytes: {bytes_total}')
if hits:
    print('White-only check failed:', file=sys.stderr)
    for hit in hits[:40]:
        print(hit, file=sys.stderr)
    if len(hits) > 40:
        print(f'... {len(hits) - 40} more', file=sys.stderr)
    sys.exit(1)
print('White-only check passed.')
print('scanned for: Student Edition, Instructor, Pro Plus Cloud, coach, roster card, clipboard, gym events, alpha')
print('scanned for code: /api/gym/cloud, /api/gym/inbox, emailLogin, entitlementRefresh, student roster, gym events')
print('scanned for store copy: coming soon, em breve, muy pronto, 近日公開')
print('no edition strings, routes, or modules in the iOS web bundle.')
PY
node "$ROOT/scripts/ios/verify-banned-terms.mjs" "$DIR"
node "$ROOT/scripts/verify-drive-bundle.mjs" ios "$DIR"
