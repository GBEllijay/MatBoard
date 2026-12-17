import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Opt-in glossary terms in the full Daily Lesson Plan editor (/notes): terms are only offered while typing,
// only the chosen ones are highlighted, and they are listed once after Closing. Everything else in the editor is unchanged.

const SHOTS = '/workspace/lesson-glossary-optin';

async function openEditor(page: Page, width = 390) {
  // The old on-device Pro switch stopped working on Dec 12 2026; run the clock before that.
  await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.coachUnlocked', '1');
    localStorage.removeItem('advantage.proUnlocked');
  });
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/notes');
  await expect(page.getByRole('heading', { name: 'Daily Lesson Plan', exact: true }).first()).toBeVisible();
}

const stored = (page: Page) =>
  page.evaluate(() => {
    const days = JSON.parse(localStorage.getItem('matboard.coach.trainingNotes.v1') ?? '{}').days ?? {};
    return Object.values(days).flatMap((day: any) => day.plans ?? [])[0] ?? null;
  });

test('the editor keeps its old format: labels, Add technique, Add game, fields and Expected duration', async ({ page }) => {
  await openEditor(page);
  for (const name of ['Technique / Drill 1', 'Technique / Drill 2', 'Technique / Drill 3', 'Warm-up', 'Specific Training / Rounds', 'Cool down']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Add technique', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add game', exact: true })).toBeVisible();
  await expect(page.locator('input[id^="notes-tech-tech-"]')).toHaveCount(3);
  await expect(page.locator('textarea[id^="notes-tech-notes-"]')).toHaveCount(3);
  await expect(page.locator('[id^="notes-tech-time-"]').first()).toBeVisible();
  // A name with no glossary words keeps the old whole-title control exactly.
  await page.locator('input[id^="notes-tech-tech-"]').first().fill('Warrior circuit');
  await expect(page.getByText('Not in the glossary yet.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add “Warrior circuit” to the glossary' })).toBeVisible();
  await page.locator('input[id^="notes-tech-tech-"]').first().fill('');
  // Nothing new shows until a term is typed.
  await expect(page.getByTestId('lesson-optin')).toHaveCount(0);
  await expect(page.getByTestId('lesson-glossary-list')).toHaveCount(0);
  await expect(page.locator('.lesson-hl__mark')).toHaveCount(0);
  // Add technique and Add game still add a block.
  await page.getByRole('button', { name: 'Add technique', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Technique / Drill 4', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add game', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Game', exact: true })).toBeVisible();
});

test('a term is offered, nothing is highlighted until chosen, a skipped term stays quiet, the list follows Closing', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openEditor(page);
  const title = page.locator('input[id^="notes-tech-tech-"]').first();
  const notes = page.locator('textarea[id^="notes-tech-notes-"]').first();
  await title.scrollIntoViewIfNeeded();
  await title.click();
  await page.keyboard.type('Armbar from the mount');
  await notes.click();
  const body = 'Start with grips on the sleeve. Keep the hips heavy and finish the armbar. ' + 'Breathe and stay patient. '.repeat(14);
  await notes.fill(body);

  // Offered, not applied.
  const prompt = page.getByTestId('lesson-optin').first();
  await expect(prompt).toBeVisible();
  await expect(prompt.getByTestId('lesson-optin-term')).toHaveText([/Armbar/, /Mount/, /Grips/]);
  await expect(page.locator('.lesson-hl__mark')).toHaveCount(0);
  expect(await title.inputValue()).toBe('Armbar from the mount');
  expect(await notes.inputValue()).toBe(body);

  // Tap targets are big enough for thumbs.
  for (const button of await prompt.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(43);
    expect(box.width).toBeGreaterThanOrEqual(43);
  }

  // Highlight Armbar and Mount, skip Grips.
  await prompt.getByRole('button', { name: 'Highlight Armbar' }).click();
  await prompt.getByRole('button', { name: 'Highlight Mount' }).click();
  await prompt.getByRole('button', { name: 'Skip Grips' }).click();
  await expect(page.getByTestId('lesson-optin')).toHaveCount(0);
  const card = page.locator('section', { has: title }).first();
  await expect(card.locator('.lesson-hl__mark')).toHaveText(['Armbar', 'mount', 'armbar']);

  // Same box, same wrapping, same scroll, and the real field still types.
  for (const field of [title, notes]) {
    const fit = await field.evaluate((el: HTMLInputElement | HTMLTextAreaElement) => {
      const mirror = el.parentElement!.querySelector('.lesson-hl__mirror') as HTMLElement;
      return { fh: el.offsetHeight, mh: mirror.offsetHeight, fw: el.clientWidth, mw: mirror.clientWidth, fs: el.scrollHeight, ms: mirror.scrollHeight };
    });
    expect(fit.mh).toBe(fit.fh);
    expect(fit.mw).toBe(fit.fw);
    expect(fit.ms).toBe(fit.fs);
  }
  await notes.evaluate((el: HTMLTextAreaElement) => {
    el.scrollTop = 40;
  });
  await expect.poll(() => notes.evaluate((el: HTMLTextAreaElement) => (el.parentElement!.querySelector('.lesson-hl__mirror') as HTMLElement).scrollTop)).toBe(40);
  await notes.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ok');
  expect(await notes.evaluate((el) => document.activeElement === el)).toBe(true);
  expect((await notes.inputValue()).endsWith(' ok')).toBe(true);

  // Skipped stays skipped after more typing, and is not highlighted or listed.
  await notes.fill(body + ' More grips work, then grips again.');
  await page.waitForTimeout(900);
  await expect(page.getByTestId('lesson-optin')).toHaveCount(0);

  // The list: after Closing, each chosen term once, linked, with an x.
  const list = page.getByTestId('lesson-glossary-list');
  await expect(list.getByTestId('lesson-glossary-list-item')).toHaveText([/Armbar/, /Mount/]);
  await expect(list.getByTestId('lesson-glossary-list-link').first()).toHaveAttribute('href', /gbase\.armbar|armbar/i);
  const order = await page.evaluate(() => {
    const listEl = document.querySelector('[data-testid="lesson-glossary-list"]');
    const closing = document.querySelector('[data-lesson-block="Closing"]');
    const add = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Add technique');
    return {
      afterClosing: !!(listEl && closing && closing.compareDocumentPosition(listEl) & Node.DOCUMENT_POSITION_FOLLOWING),
      beforeAdd: !!(listEl && add && listEl.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(order.afterClosing).toBe(true);

  // Stored on the plan: chosen and skipped ids.
  await expect.poll(async () => (await stored(page))?.glossaryTaught).toEqual(['gbase.armbar', 'gbase.mount']);
  expect((await stored(page))?.glossaryDismissed).toEqual(['gbase.grips']);

  // x un-highlights a term; it is offered again.
  await list.getByRole('button', { name: 'Remove Mount from this lesson' }).click();
  await expect(list.getByTestId('lesson-glossary-list-item')).toHaveText([/Armbar/]);
  await expect(card.locator('.lesson-hl__mark')).toHaveText(['Armbar', 'armbar']);
  await expect(page.getByTestId('lesson-optin').first()).toContainText('Mount');
  await expect.poll(async () => (await stored(page))?.glossaryTaught).toEqual(['gbase.armbar']);

  // A reload keeps the choices and the skipped term.
  await page.reload();
  await expect(page.getByTestId('lesson-glossary-list').getByTestId('lesson-glossary-list-item')).toHaveText([/Armbar/]);
  await expect(page.locator('.lesson-hl__mark').first()).toBeVisible();
});

test('the presenter view is untouched: no prompt, highlight or list', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.coachUnlocked', '1');
    localStorage.removeItem('advantage.proUnlocked');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/notes?from=coach');
  await expect(page.getByRole('heading', { name: 'Daily Lesson Plan', exact: true })).toBeVisible();
  await expect(page.getByTestId('lesson-optin')).toHaveCount(0);
  await expect(page.getByTestId('lesson-glossary-list')).toHaveCount(0);
  await expect(page.locator('.lesson-hl')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Closing/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add technique', exact: true })).toHaveCount(0);
});

test('screenshots at 390px: the prompt, a highlighted term, the list after Closing', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openEditor(page);
  const title = page.locator('input[id^="notes-tech-tech-"]').first();
  const notes = page.locator('textarea[id^="notes-tech-notes-"]').first();
  await title.fill('Armbar from the mount');
  await notes.fill('Start with grips on the sleeve, keep the hips heavy, then finish.');
  const card = page.locator('section[data-lesson-block="Technique / Drill 1"]');
  await expect(page.getByTestId('lesson-optin').first()).toBeVisible();
  await card.screenshot({ path: SHOTS + '/1-prompt-390.png' });
  const prompt = page.getByTestId('lesson-optin').first();
  await prompt.getByRole('button', { name: 'Highlight Armbar' }).click();
  await prompt.getByRole('button', { name: 'Highlight Mount' }).click();
  await prompt.getByRole('button', { name: 'Skip Grips' }).click();
  await expect(card.locator('.lesson-hl__mark')).toHaveCount(2);
  await card.screenshot({ path: SHOTS + '/2-highlight-390.png' });
  const list = page.getByTestId('lesson-glossary-list');
  await list.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -220));
  await page.screenshot({ path: SHOTS + '/3-list-after-closing-390.png' });
});
