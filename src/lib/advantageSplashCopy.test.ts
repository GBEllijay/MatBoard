import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { isStrictAdvantageSplash, outcomeSplashLine, type MatchOutcome, type ScoreLine } from './outcomes.ts';
import { easterEggActive } from './easterEggs.ts';

const line = (points: number, advantages = 0, disadvantages = 0): ScoreLine => ({ points, advantages, disadvantages });
const pointsWin = (side: 'blue' | 'white'): MatchOutcome => ({
  call: 'win',
  side,
  method: 'points',
  scoreReason: 'advantages',
  source: 'auto',
  at: 1,
});
const on = (blue: ScoreLine, white: ScoreLine) => ({ easterEggsOn: easterEggActive(true, 'advantage-win'), blue, white });
const off = (blue: ScoreLine, white: ScoreLine) => ({ easterEggsOn: easterEggActive(false, 'advantage-win'), blue, white });

describe('Winner by Advantage splash wording', () => {
  it('0–0 points, 1–0 advantages, Easter eggs ON → "Winner by Advantage" (blue or white winner)', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue'), on(line(0, 1), line(0, 0))), 'Winner by Advantage');
    assert.equal(outcomeSplashLine(pointsWin('white'), on(line(0, 0), line(0, 1))), 'Winner by Advantage');
  });

  it('0–0 points, 1–0 advantages, Easter eggs OFF → "Winner by points"', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue'), off(line(0, 1), line(0, 0))), 'Winner by points');
  });

  it('2–2 points, 1–0 advantages, Easter eggs ON → "Winner by points"', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue'), on(line(2, 1), line(2, 0))), 'Winner by points');
  });

  it('0–0 points, 2–0 advantages, Easter eggs ON → "Winner by points"', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue'), on(line(0, 2), line(0, 0))), 'Winner by points');
  });

  it('0–0 points, 2–1 advantages, Easter eggs ON → "Winner by points"', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue'), on(line(0, 2), line(0, 1))), 'Winner by points');
  });

  it('normal points win (4–0) → "Winner by points"', () => {
    const win: MatchOutcome = { ...pointsWin('blue'), scoreReason: 'points' };
    assert.equal(outcomeSplashLine(win, on(line(4), line(0))), 'Winner by points');
  });

  it('no board context (older callers) → unchanged "Winner by points"', () => {
    assert.equal(outcomeSplashLine(pointsWin('blue')), 'Winner by points');
  });

  it('submission, referee decision and DQ never get the Advantage wording', () => {
    const board = on(line(0, 1), line(0, 0));
    assert.equal(
      outcomeSplashLine({ call: 'win', side: 'blue', method: 'submission', source: 'manual', at: 1 }, board),
      'Winner by submission',
    );
    assert.equal(
      outcomeSplashLine({ call: 'win', side: 'blue', method: 'decision', source: 'manual', at: 1 }, board),
      'Winner by decision',
    );
    assert.equal(
      outcomeSplashLine({ call: 'dq', side: 'white', reason: 'technical', source: 'manual', at: 1 }, board),
      'Disqualified — Technical',
    );
    assert.equal(isStrictAdvantageSplash({ call: 'dq', side: 'blue' }, board), false);
  });

  it('the recorded winner must be the side with the advantage', () => {
    assert.equal(outcomeSplashLine(pointsWin('white'), on(line(0, 1), line(0, 0))), 'Winner by points');
  });

  it('Match Display passes the Easter egg toggle and board to the splash', () => {
    const display = readFileSync(new URL('../pages/MatchDisplay.tsx', import.meta.url), 'utf8');
    assert.match(display, /<OutcomeSplash[\s\S]*easterEggsOn: easterEggActive\(match\.easterEggs, 'advantage-win'/);
    const splash = readFileSync(new URL('../components/OutcomeSplash.tsx', import.meta.url), 'utf8');
    assert.match(splash, /outcomeSplashLine\(outcome, board\)/);
  });

  it('every full locale catalog carries splashAdvantage with a capital-A Advantage in English', () => {
    const expect: Record<string, string> = {
      en: 'Winner by Advantage',
      'ios-en': 'Winner by Advantage',
      'es-419': 'Victoria por Advantage',
      'ios-es-419': 'Victoria por Advantage',
      'pt-BR': 'Vitória por Advantage',
      'ios-pt-BR': 'Vitória por Advantage',
      ja: 'Advantage勝ち',
      'ios-ja': 'Advantage勝ち',
    };
    for (const [locale, value] of Object.entries(expect)) {
      const bag = JSON.parse(readFileSync(new URL('../locales/' + locale + '/scoreboard.json', import.meta.url), 'utf8'));
      assert.equal(bag.splashAdvantage, value, locale);
    }
  });
});
