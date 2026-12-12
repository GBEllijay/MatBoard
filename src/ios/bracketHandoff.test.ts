import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('the iOS app mounts the website bracket, scoreboard, and controller', () => {
  const app = read('./App.tsx');
  const page = read('../pages/Tournament.tsx');
  const dormant = read('../../scripts/ios/dormantStubPlugin.ts');
  assert.match(app, /import \{ TournamentPage \} from '\.\.\/pages\/Tournament'/);
  assert.match(app, /import \{ MatchDisplayPage \} from '\.\.\/pages\/MatchDisplay'/);
  assert.match(app, /import \{ MatchControllerPage \} from '\.\.\/pages\/MatchController'/);
  assert.match(app, /path="\/white\/brackets"/);
  assert.match(app, /path="\/match"/);
  assert.match(app, /path="\/match\/control"/);
  assert.doesNotMatch(dormant, /pages\/Tournament/);
  assert.doesNotMatch(dormant, /lib\/tournamentStore/);
  assert.doesNotMatch(dormant, /lib\/bracketBout/);
  assert.match(page, /className="t-score"/);
  assert.match(page, /className=\{`t-mark t-mark--win/);
  assert.match(page, /className=\{`t-mark t-mark--dq/);
  assert.match(page, /openBracketBout\(matchId\)/);
  assert.match(page, /aria-label=\{t\('brackets:showMenu'\)\}/);
  assert.match(page, /IOS_WHITE_BUNDLE \? t\('brackets:hideMenu'\)/);
  assert.match(page, /\{IOS_WHITE_BUNDLE \? null : \(/);
  assert.doesNotMatch(page, /if \(!menuHidden\) return;\s*const target/);
});

test('phone landscape keeps bracket pills at full size and gives them a 44px target', () => {
  const zoom = read('../lib/pinchZoom.ts');
  const board = read('../pages/tournamentBoard.css');
  assert.match(zoom, /isPhoneLandscapeBoard/);
  assert.match(zoom, /PHONE_LANDSCAPE_MAX_HEIGHT = 520/);
  assert.match(board, /env\(safe-area-inset-right, 0px\)/);
  assert.match(board, /env\(safe-area-inset-bottom, 0px\)/);
  assert.match(board, /min-width: 44px/);
  assert.match(board, /\.tournament\.tournament--clean \.t-slot__marks/);
  assert.match(board, /html\.ios-white \.tournament\.tournament--clean \.t-slot__marks/);
});

test('bracket name fields stay about 20 characters wide beside WIN and DQ', () => {
  const board = read('../pages/tournamentBoard.css');
  assert.match(board, /min-aspect-ratio: 3\/4/);
  assert.match(board, /\.t-slot__name input \{\s*box-sizing: content-box;\s*width: 20ch;\s*min-width: 20ch;\s*max-width: 20ch;/);
  assert.match(board, /grid-template-columns: max-content auto;/);
  assert.match(board, /text-overflow: ellipsis;/);
  assert.match(board, /html\.ios-white \.tournament\.tournament--clean \.t-slot__marks,\s*html\.ios-white \.tournament\.tournament--clean \.t-match__play \{\s*display: grid;/);
  assert.match(
    board,
    /html\.ios-white \.tournament\.tournament--clean \.bracket-list \.t-slot__marks,\s*html\.ios-white \.tournament\.tournament--clean \.bracket-list \.t-match__play \{\s*display: grid;/,
  );
});
