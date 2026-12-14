import { expect, test, type Page } from '@playwright/test';

// The glossary highlight sits behind the real fields in the Daily Lesson Plan. It has to line up word for word,
// follow the scroll, and never get in the way of typing. The list of terms sits after Closing, and every save
// stores the terms taught.

async function openPlan(page: Page, width: number) {
  // The old on-device Pro switch stopped working on Dec 12 2026; run the clock before that.
  await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.coachUnlocked', '1');
    localStorage.setItem('advantage.proUnlocked', '1');
  });
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/notes');
  await expect(page.getByRole('heading', { name: 'Daily Lesson Plan', exact: true }).first()).toBeVisible();
}

for (const width of [390, 1100]) {
  test('glossary words are highlighted in place at ' + width + 'px, typing and scrolling stay normal, the list follows Closing', async ({ page }) => {
    await openPlan(page, width);
    const title = page.locator('input[id^="notes-tech-tech-"]').first();
    await title.scrollIntoViewIfNeeded();
    await title.click();
    await page.keyboard.type('Armbar from the mount');
    const notes = page.locator('textarea[id^="notes-tech-notes-"]').first();
    await notes.click();
    const long = 'Finish with a kimura or a triangle. Then double leg to side control. ' + 'Keep the hips heavy and breathe. '.repeat(14) + 'End in mount.';
    await notes.fill(long);

    const card = page.locator('section', { has: title }).first();
    await expect(card.locator('.lesson-hl__mark')).toHaveText(['Armbar', 'mount', 'kimura', 'triangle', 'double leg', 'side control', 'mount']);
    await expect(card.getByTestId('lesson-glossary-inside')).toContainText('Glossary terms here: Armbar, Mount, Kimura');
    await expect(card.getByTestId('lesson-glossary-add-whole')).toBeVisible();

    // Same box, same wrapping, same height of text, for the name and the notes.
    for (const field of [title, notes]) {
      const fit = await field.evaluate((el: HTMLInputElement | HTMLTextAreaElement) => {
        const mirror = el.parentElement!.querySelector('.lesson-hl__mirror') as HTMLElement;
        return { fh: el.offsetHeight, mh: mirror.offsetHeight, fw: el.clientWidth, mw: mirror.clientWidth, fs: el.scrollHeight, ms: mirror.scrollHeight };
      });
      expect(fit.mh).toBe(fit.fh);
      expect(fit.mw).toBe(fit.fw);
      expect(fit.ms).toBe(fit.fs);
    }

    // Scrolling the long notes moves the highlight with the words.
    await notes.evaluate((el: HTMLTextAreaElement) => {
      el.scrollTop = 40;
    });
    await expect.poll(() => notes.evaluate((el: HTMLTextAreaElement) => (el.parentElement!.querySelector('.lesson-hl__mirror') as HTMLElement).scrollTop)).toBe(40);

    // The real field still takes typing and keeps focus.
    await notes.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' ok');
    expect(await notes.evaluate((el) => document.activeElement === el)).toBe(true);
    expect((await notes.inputValue()).endsWith(' ok')).toBe(true);
    expect(await title.inputValue()).toBe('Armbar from the mount');

    // The list of the day's terms is the last thing after the Closing block.
    const order = await page.evaluate(() => {
      const list = document.querySelector('[data-testid="lesson-glossary-tags"]');
      const closing = document.querySelector('[data-lesson-block="Closing"]');
      return list && closing ? !!(closing.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    });
    expect(order).toBe(true);

    // The terms taught are stored on the lesson record.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const days = JSON.parse(localStorage.getItem('matboard.coach.trainingNotes.v1') ?? '{}').days ?? {};
          return Object.values(days).flatMap((day: any) => (day.plans ?? []).map((plan: any) => plan.glossaryTaught))[0];
        }),
      )
      .toEqual(['gbase.armbar', 'gbase.mount', 'gbase.kimura', 'gbase.triangle-choke', 'gbase.double-leg', 'gbase.side-control']);
  });
}
