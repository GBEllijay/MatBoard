import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  bracketSkinMenuFrame,
  isShortLandscapeMenu,
  placeBracketSkinMenu,
  skinRowClickPoint,
  type SafeInsets,
} from './bracketSkinMenuLayout.ts';

/**
 * White bracket skins the owner listed: Advantage, Dark, Podium & Mat Strip,
 * then Dinos, Stars & unicorns, Robots, Space, Ocean, Superheroes, then Off
 * and Grandmaster cheer. Competition stays off the White board.
 */
const THEME_COUNT = 3;
const KID_COUNT = 6;
const ROW = 84;
const HEADING = 28;
const CHOICES = 52;
const PAD = 22;

const PHONES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

function portraitSafe(): SafeInsets {
  return { top: 47, right: 0, bottom: 34, left: 0 };
}

function landscapeSafe(): SafeInsets {
  return { top: 0, right: 47, bottom: 21, left: 47 };
}

function contentHeight(columns: number): number {
  const themeRows = Math.ceil(THEME_COUNT / columns);
  const kidRows = Math.ceil(KID_COUNT / columns);
  return PAD + themeRows * ROW + HEADING + kidRows * ROW + CHOICES;
}

/** One entry per tappable skin row, top to bottom, inside the menu. */
function skinRows(columns: number): { name: string; top: number; height: number }[] {
  const rows: { name: string; top: number; height: number }[] = [];
  let y = PAD / 2;
  const push = (name: string, height: number) => {
    rows.push({ name, top: y, height });
    y += height;
  };
  for (let i = 0; i < Math.ceil(THEME_COUNT / columns); i += 1) push(`themes-${i}`, ROW);
  push('kids-heading', HEADING);
  for (let i = 0; i < Math.ceil(KID_COUNT / columns); i += 1) push(`kids-${i}`, ROW);
  push('off-and-cheer', CHOICES);
  return rows;
}

function anchorNearDock(width: number, height: number, safe: SafeInsets, dockHeight: number) {
  const buttonHeight = 42;
  const bottom = height - safe.bottom - 10;
  const top = bottom - dockHeight;
  return {
    anchorTop: top + 8,
    anchorBottom: top + 8 + buttonHeight,
    anchorLeft: safe.left + 12,
    viewportWidth: width,
    viewportHeight: height,
    safe,
  };
}

function assertInsideSafe(
  box: { top: number; left: number; width: number; maxHeight: number },
  width: number,
  height: number,
  safe: SafeInsets,
) {
  assert.ok(box.top >= safe.top - 0.5, `top ${box.top} is above the safe area ${safe.top}`);
  assert.ok(box.left >= safe.left - 0.5, `left ${box.left} is left of the safe area ${safe.left}`);
  assert.ok(
    box.top + box.maxHeight <= height - safe.bottom + 0.5,
    `bottom ${box.top + box.maxHeight} passes the safe area ${height - safe.bottom}`,
  );
  assert.ok(
    box.left + box.width <= width - safe.right + 0.5,
    `right ${box.left + box.width} passes the safe area ${width - safe.right}`,
  );
  assert.ok(box.maxHeight >= ROW, `menu height ${box.maxHeight} cannot show a skin`);
}

test('portrait phones keep three columns and landscape phones use more when the screen is wide', () => {
  assert.equal(isShortLandscapeMenu(390, 844), false);
  assert.equal(isShortLandscapeMenu(844, 390), true);
  for (const phone of PHONES) {
    const portrait = bracketSkinMenuFrame({
      viewportWidth: phone.width,
      viewportHeight: phone.height,
      safe: portraitSafe(),
    });
    assert.equal(portrait.columns, 3, `${phone.width}x${phone.height} portrait`);
    assert.ok(portrait.width <= 360);
    assert.ok(portrait.innerLeft >= portraitSafe().left);
    assert.ok(portrait.innerRight <= phone.width - portraitSafe().right);

    const landscape = bracketSkinMenuFrame({
      viewportWidth: phone.height,
      viewportHeight: phone.width,
      safe: landscapeSafe(),
    });
    assert.ok(landscape.columns >= 4, `${phone.height}x${phone.width} landscape columns ${landscape.columns}`);
    assert.ok(landscape.innerLeft >= 47);
    assert.ok(landscape.innerRight <= phone.height - 47);
    assert.ok(landscape.width <= landscape.innerRight - landscape.innerLeft);
  }
});

test('every skin row is inside the safe area and clickable in portrait and landscape', () => {
  for (const phone of PHONES) {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const landscape = orientation === 'landscape';
      const width = landscape ? phone.height : phone.width;
      const height = landscape ? phone.width : phone.height;
      const safe = landscape ? landscapeSafe() : portraitSafe();
      const dock = landscape ? 150 : 120;
      const frame = bracketSkinMenuFrame({ viewportWidth: width, viewportHeight: height, safe });
      const content = contentHeight(frame.columns);
      const box = placeBracketSkinMenu({
        ...anchorNearDock(width, height, safe, dock),
        contentHeight: content,
      });
      assertInsideSafe(box, width, height, safe);
      if (!landscape) {
        assert.equal(box.scrollable, false, `${width}x${height} portrait should show the full list`);
        assert.ok(box.maxHeight + 1 >= content);
      } else if (box.scrollable) {
        assert.ok(box.maxHeight < content, 'a scrolling landscape menu is capped');
        assert.ok(box.maxHeight <= height - safe.top - safe.bottom);
      }

      for (const row of skinRows(frame.columns)) {
        const point = skinRowClickPoint(box, content, row.top, row.height);
        assert.ok(point, `${orientation} ${width}x${height} ${row.name} cannot scroll into view`);
        assert.ok(point.y >= box.top && point.y <= box.top + box.maxHeight, row.name);
        assert.ok(point.y >= safe.top && point.y <= height - safe.bottom, `${row.name} click is outside the safe area`);
        assert.ok(point.x >= safe.left && point.x <= width - safe.right, `${row.name} click is outside the side safe area`);
      }
    }
  }
});

test('a menu that used to hang above the screen stays fully on screen', () => {
  const box = placeBracketSkinMenu({
    viewportWidth: 844,
    viewportHeight: 390,
    safe: landscapeSafe(),
    anchorTop: 250,
    anchorBottom: 292,
    anchorLeft: 59,
    contentHeight: 520,
  });
  assertInsideSafe(box, 844, 390, landscapeSafe());
  assert.equal(box.scrollable, true);
  assert.ok(box.top >= landscapeSafe().top);
  const first = skinRowClickPoint(box, 520, 11, ROW);
  assert.ok(first);
  assert.ok(first.y >= box.top && first.y <= box.top + box.maxHeight);
});

test('the small X is gone because it did the same thing as Hide menu, and the menu paints above the mat stripes', () => {
  const page = readFileSync(new URL('../pages/Tournament.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../pages/tournamentBoard.css', import.meta.url), 'utf8');
  assert.equal(page.includes('tournament__menu-x'), false);
  assert.equal(page.includes("t('ios:text')"), false);
  assert.match(page, /hideBracketMenu\(\)/);
  assert.match(page, /suppressed=\{skinButtonSuppressed \|\| menuHidden\}/);
  assert.match(css, /\.kids-skin__picker \{[^}]*z-index:\s*36/s);
  assert.match(css, /overscroll-behavior:\s*contain/);
  assert.match(css, /--skin-menu-cols/);
  assert.match(css, /var\(--safe-t/);
  assert.match(css, /var\(--safe-b/);
  assert.match(css, /var\(--safe-l/);
  assert.match(css, /var\(--safe-r/);
  assert.match(board, /main\.tournament > \.tournament__board \{[^}]*min-width:\s*0/s);
  assert.match(board, /main\.tournament > \.tournament__tools \{[^}]*min-width:\s*0/s);
  assert.match(board, /var\(--safe-r\)/);
  assert.match(board, /var\(--safe-l\)/);
  assert.equal(board.includes('.tournament__menu-x'), false);
});

test('the bracket menu starts hidden and the Menu button is a big, always-on-screen target', () => {
  const page = readFileSync(new URL('../pages/Tournament.tsx', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../pages/tournamentBoard.css', import.meta.url), 'utf8');
  assert.match(page, /const \[menuHidden, setMenuHidden\] = useState\(true\)/);
  // The menu does not pop back open when a fullscreen carried over from the scoreboard closes.
  assert.match(page, /enteredFullscreenHere/);
  // The Menu button is mounted whenever the menu is hidden, on every skin.
  assert.match(page, /\{menuHidden \? \(\s*<button[^>]*className="chip tournament__show-menu"/s);
  assert.match(page, /\{t\('brackets:menu'\)\}/);
  const button = board.match(/main\.tournament > \.tournament__show-menu \{([^}]*)\}/s)?.[1] ?? '';
  assert.match(button, /position:\s*fixed/);
  assert.match(button, /min-height:\s*48px/);
  assert.match(button, /min-width:\s*88px/);
  assert.match(button, /env\(safe-area-inset-right/);
  assert.match(button, /env\(safe-area-inset-bottom/);
  assert.doesNotMatch(board, /tournament__show-menu[^{]*\{[^}]*display:\s*none/s);
});
