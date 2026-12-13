import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADVANTAGE_BRACKET_THEME,
  COMPETITION_BRACKET_SKINS,
  isCompetitionBracketSkin,
  BRACKET_SKIN_THEMES,
  BRACKET_THEME_KEY,
  BRACKET_THEME_LABELS,
  BRACKET_THEMES,
  DEFAULT_BRACKET_THEME,
  WHITE_BRACKET_ART_SKINS,
  WHITE_BRACKET_SKIN_THEMES,
  WHITE_BRACKET_THEME,
  isWhiteBracketArtSkin,
  bracketThemeOptions,
  getBracketTheme,
  isBracketSkinTheme,
  isBracketTheme,
  paintedBracketTheme,
  podiumThemeOpen,
  setBracketTheme,
  visibleBracketTheme,
} from './bracketTheme.ts';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

const storage = memoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

test('Arena is the default Competition bracket theme; Advantage (bright) stays the fallback look', () => {
  storage.removeItem(BRACKET_THEME_KEY);
  assert.equal(DEFAULT_BRACKET_THEME, 'comp-arena');
  assert.equal(ADVANTAGE_BRACKET_THEME, 'bright');
  assert.equal(getBracketTheme(), 'comp-arena');
});

test('Three Competition skins are registered, labelled, saved, and listed after the base themes', () => {
  assert.deepEqual([...COMPETITION_BRACKET_SKINS], ['comp-arena', 'comp-podium', 'comp-mat']);
  assert.equal(BRACKET_THEME_LABELS['comp-arena'], 'Arena');
  assert.equal(BRACKET_THEME_LABELS['comp-podium'], 'Championship Podium');
  assert.equal(BRACKET_THEME_LABELS['comp-mat'], 'Competition Mat');
  for (const id of COMPETITION_BRACKET_SKINS) {
    assert.equal(isBracketTheme(id), true, id);
    assert.equal(isCompetitionBracketSkin(id), true, id);
    assert.equal(isBracketSkinTheme(id), false, id);
    setBracketTheme(id);
    assert.equal(getBracketTheme(), id);
    assert.equal(localStorage.getItem(BRACKET_THEME_KEY), id);
  }
  assert.equal(isCompetitionBracketSkin('podium'), false);
  assert.deepEqual(bracketThemeOptions(false, false, true), ['bright', 'dark', ...COMPETITION_BRACKET_SKINS]);
  assert.deepEqual(bracketThemeOptions(true, true, true), ['bright', 'dark', 'podium', ...COMPETITION_BRACKET_SKINS, ...BRACKET_SKIN_THEMES]);
  assert.deepEqual(bracketThemeOptions(false, false, true), ['bright', 'dark', ...COMPETITION_BRACKET_SKINS]);
  // Existing skins stay selectable.
  assert.deepEqual(bracketThemeOptions(true, false), ['bright', 'dark', 'podium', ...WHITE_BRACKET_SKIN_THEMES]);
  setBracketTheme('bright');
});

test('Competition skins paint on the Competition bracket, not the plain Coach demo or the White board', () => {
  assert.equal(visibleBracketTheme('comp-arena', {}), 'comp-arena');
  assert.equal(visibleBracketTheme('comp-mat', { competitionSkins: true }), 'comp-mat');
  assert.equal(visibleBracketTheme('comp-podium', { competitionSkins: false }), 'bright');
  assert.equal(visibleBracketTheme('comp-arena', { plainCoach: true }), 'bright');
});

test('Podium & Mat Strip is a registered bracket theme alongside Advantage and Dark', () => {
  assert.deepEqual([...BRACKET_THEMES], ['bright', 'dark', 'podium']);
  assert.equal(WHITE_BRACKET_THEME, 'podium');
  assert.equal(BRACKET_THEME_LABELS.bright, 'Advantage');
  assert.equal(BRACKET_THEME_LABELS.dark, 'Dark');
  assert.equal(BRACKET_THEME_LABELS.podium, 'Podium & Mat Strip');
  assert.equal(isBracketTheme('podium'), true);
  assert.equal(isBracketTheme('beige-tatami'), false);
});

test('Bracket theme persists Bright, Dark, and Podium', () => {
  setBracketTheme('dark');
  assert.equal(getBracketTheme(), 'dark');
  assert.equal(localStorage.getItem(BRACKET_THEME_KEY), 'dark');
  setBracketTheme('podium');
  assert.equal(getBracketTheme(), 'podium');
  assert.equal(localStorage.getItem(BRACKET_THEME_KEY), 'podium');
  setBracketTheme('bright');
  assert.equal(getBracketTheme(), 'bright');
  assert.equal(localStorage.getItem(BRACKET_THEME_KEY), 'bright');
});

test('Unknown stored theme falls back to the default (Arena)', () => {
  localStorage.setItem(BRACKET_THEME_KEY, 'beige-tatami');
  assert.equal(getBracketTheme(), 'comp-arena');
});

test('Podium is listed only when White base skins are open', () => {
  assert.equal(podiumThemeOpen(false), false);
  assert.deepEqual(bracketThemeOptions(false), ['bright', 'dark']);
  assert.equal(podiumThemeOpen(true), true);
  assert.deepEqual(bracketThemeOptions(true), ['bright', 'dark', 'podium', ...WHITE_BRACKET_SKIN_THEMES]);
});

test('visibleBracketTheme falls back when Podium is not allowed or Coach demo is plain', () => {
  assert.equal(visibleBracketTheme('podium', { whiteBaseSkins: true }), 'podium');
  assert.equal(visibleBracketTheme('podium', { whiteBaseSkins: false }), 'bright');
  assert.equal(visibleBracketTheme('dark', { whiteBaseSkins: false }), 'dark');
  assert.equal(visibleBracketTheme('podium', { plainCoach: true, whiteBaseSkins: true }), 'bright');
  assert.equal(visibleBracketTheme('dark', { plainCoach: true, whiteBaseSkins: true }), 'bright');
});

test('Polished bracket skins are listed after the base themes only when polished skins are open', () => {
  assert.equal(BRACKET_SKIN_THEMES.length, 16);
  assert.deepEqual(bracketThemeOptions(true, false), ['bright', 'dark', 'podium', ...WHITE_BRACKET_SKIN_THEMES]);
  assert.deepEqual(bracketThemeOptions(false, true), ['bright', 'dark', ...BRACKET_SKIN_THEMES]);
  assert.deepEqual(bracketThemeOptions(true, true), ['bright', 'dark', 'podium', ...BRACKET_SKIN_THEMES]);
  for (const slug of BRACKET_SKIN_THEMES) {
    assert.equal(isBracketTheme(slug), true, slug);
    assert.equal(isBracketSkinTheme(slug), true, slug);
    assert.ok(BRACKET_THEME_LABELS[slug], slug);
  }
  assert.equal(isBracketSkinTheme('podium'), false);
  assert.equal(BRACKET_THEME_LABELS['arcade-fighter'], 'Arcade Fighter');
  assert.equal(BRACKET_THEME_LABELS.calcadao, 'Calçadão');
});

test('A stored bracket skin persists and paints only when polished skins are open', () => {
  setBracketTheme('mech-battle');
  assert.equal(getBracketTheme(), 'mech-battle');
  assert.equal(localStorage.getItem(BRACKET_THEME_KEY), 'mech-battle');
  assert.equal(visibleBracketTheme('mech-battle', { polishedSkins: true }), 'mech-battle');
  assert.equal(visibleBracketTheme('mech-battle', { polishedSkins: false }), 'bright');
  assert.equal(visibleBracketTheme('mech-battle', {}), 'bright');
  assert.equal(visibleBracketTheme('mech-battle', { plainCoach: true, polishedSkins: true }), 'bright');
  setBracketTheme('bright');
});

test('A kids skin paints on Advantage instead of leaving Podium in the class list', () => {
  assert.equal(paintedBracketTheme('podium', true), 'bright');
  assert.equal(paintedBracketTheme('podium', false), 'podium');
  assert.equal(paintedBracketTheme('dark', true), 'dark');
  assert.equal(paintedBracketTheme('bright', true), 'bright');
  assert.equal(paintedBracketTheme('comp-arena', true), 'comp-arena');
});

test('Saved keynote bracket theme maps to Stage and rewrites the stored slug', () => {
  localStorage.setItem(BRACKET_THEME_KEY, 'keynote');
  assert.equal(getBracketTheme(), 'stage');
  assert.equal(localStorage.getItem(BRACKET_THEME_KEY), 'stage');
});

test('Six bracket art skins are open on White: Brasil, Calçadão, Woodblock, Reggae, Visionary, Mech Battle', () => {
  assert.deepEqual([...WHITE_BRACKET_ART_SKINS].sort(), ['brasil', 'calcadao', 'mech-battle', 'reggae', 'visionary', 'woodblock']);
  assert.deepEqual([...WHITE_BRACKET_SKIN_THEMES], ['brasil', 'calcadao', 'woodblock', 'reggae', 'visionary', 'mech-battle']);
  for (const slug of WHITE_BRACKET_ART_SKINS) {
    assert.equal(isWhiteBracketArtSkin(slug), true, slug);
    assert.equal(isBracketSkinTheme(slug), true, slug);
    // White base skins open: the picker lists the skin and it paints, with no Media Edition door.
    assert.ok(bracketThemeOptions(true, false, false).includes(slug), slug + ': listed on White');
    assert.equal(visibleBracketTheme(slug, { whiteBaseSkins: true, polishedSkins: false, competitionSkins: false }), slug, slug + ': paints on White');
    // White skins closed: falls back to Advantage.
    assert.equal(visibleBracketTheme(slug, { whiteBaseSkins: false, polishedSkins: false }), 'bright', slug + ': closed');
    assert.ok(!bracketThemeOptions(false, false, false).includes(slug), slug + ': not listed when White is closed');
    // Switch to the skin and back to an existing theme.
    setBracketTheme(slug);
    assert.equal(getBracketTheme(), slug);
    setBracketTheme('podium');
    assert.equal(getBracketTheme(), 'podium');
  }
  setBracketTheme('bright');
});

test('Every other polished bracket skin stays Media Edition and above', () => {
  const others = BRACKET_SKIN_THEMES.filter((slug) => !isWhiteBracketArtSkin(slug));
  assert.equal(others.length, 10);
  for (const slug of others) {
    assert.ok(!bracketThemeOptions(true, false, false).includes(slug), slug + ': not listed on White');
    assert.equal(visibleBracketTheme(slug, { whiteBaseSkins: true, polishedSkins: false }), 'bright', slug + ': does not paint on White');
    assert.equal(visibleBracketTheme(slug, { whiteBaseSkins: true, polishedSkins: true }), slug, slug + ': paints with Media');
  }
});
