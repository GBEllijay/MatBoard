import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Landscape bracket tree: readiness is a left-edge bar plus a top-left check,
 * clear of DQ. Portrait keeps the check on the name row.
 */

const ROSTER = {
  version: 1,
  entries: [
    {
      id: 'ready',
      name: 'Ready Rio',
      gym: 'Harbor',
      weight: '170',
      division: 'Adult',
      age: '29',
      rank: 'Purple',
      checkedIn: true,
      ready: true,
      madeWeight: true,
    },
    {
      id: 'in',
      name: 'In Ira',
      gym: 'Eastside',
      weight: '160',
      division: 'Adult',
      age: '31',
      rank: 'Blue',
      checkedIn: true,
      ready: false,
      madeWeight: true,
    },
    {
      id: 'out',
      name: 'Out Owen',
      gym: 'Westgate',
      weight: '155',
      division: 'Adult',
      age: '27',
      rank: 'White',
      checkedIn: false,
      ready: false,
      madeWeight: false,
    },
    {
      id: 'long',
      name: 'Alexandria Riverstone-Quinn',
      gym: 'Harbor',
      weight: '145',
      division: 'Adult',
      age: '30',
      rank: 'Brown',
      checkedIn: true,
      ready: true,
      madeWeight: true,
    },
  ],
};

const SKINS = ['Advantage', 'Dark', 'Podium & Mat Strip', 'Dinos', 'Stars & unicorns', 'Robots', 'Space', 'Ocean', 'Superheroes'] as const;

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function unlock(page: Page) {
  await page.clock.install({ time: new Date('2026-11-01T15:00:00Z') });
  await page.addInitScript((roster) => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
    localStorage.setItem('matboard.bracketTheme.v1', 'bright');
    localStorage.setItem('matboard.kidsScoreboard.v1', JSON.stringify({ enabled: false, skin: 'dinos', mascot: true }));
    localStorage.setItem('matboard.bracketRoster.v1', JSON.stringify(roster));
  }, ROSTER);
}

async function pickSkin(page: Page, label: string) {
  await page.getByRole('button', { name: /^Skins/ }).click();
  const picker = page.locator('.kids-skin__picker');
  await picker.getByRole('radio', { name: label }).click();
  await expect(page.locator('.kids-skin__picker, .skin-pick__picker')).toHaveCount(0);
}

async function assertLandscapeSlot(slot: Locator, presence: 'ready' | 'in' | 'out') {
  const slotBox = await slot.boundingBox();
  const dqBox = await slot.locator('.t-mark--dq').boundingBox();
  const nameBox = await slot.locator('input').boundingBox();
  expect(slotBox, 'slot box').toBeTruthy();
  expect(dqBox, 'DQ box').toBeTruthy();
  expect(nameBox, 'name box').toBeTruthy();
  if (!slotBox || !dqBox || !nameBox) return;

  if (presence === 'out') {
    await expect(slot.locator('.t-slot__chip')).toHaveCount(0);
    await expect(slot.locator('.t-slot__rail')).toHaveCount(0);
    return;
  }

  const chip = slot.locator('.t-slot__chip');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText('✓');
  const chipBox = await chip.boundingBox();
  expect(chipBox, 'chip box').toBeTruthy();
  if (!chipBox) return;

  expect(chipBox.x + chipBox.width / 2).toBeLessThan(slotBox.x + slotBox.width * 0.4);
  expect(chipBox.y).toBeLessThan(slotBox.y + slotBox.height * 0.55);
  expect(overlaps(chipBox, dqBox), `${presence} check overlaps DQ`).toBe(false);
  expect(overlaps(chipBox, nameBox), `${presence} check overlaps the name`).toBe(false);

  const rail = slot.locator('.t-slot__rail');
  await expect(rail).toHaveCount(1);
  const shadow = await rail.evaluate((el) => getComputedStyle(el).boxShadow);
  const expected = presence === 'ready' ? 'rgb(22, 163, 74)' : 'rgb(154, 163, 178)';
  expect(shadow).toContain(expected);
  expect(await rail.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  expect(await chip.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  expect(await slot.evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
}

test('landscape readiness stays off DQ on every bracket skin, and portrait does not move', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await unlock(page);
  await page.goto('/white/brackets?from=white');
  await expect(page.locator('.bracket')).toBeVisible();
  await page.getByRole('button', { name: '16', exact: true }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '4', exact: true }).click();
  await expect(page.locator('.bracket')).toHaveAttribute('aria-label', /4-competitor/);
  const inputs = page.locator('.bracket .t-slot input');
  const count = await inputs.count();
  let typedOut = false;
  for (let index = 0; index < count; index += 1) {
    const input = inputs.nth(index);
    if ((await input.inputValue()) !== '') continue;
    await input.fill('Out Owen');
    await input.press('Tab');
    typedOut = true;
    break;
  }
  expect(typedOut).toBe(true);
  await expect(page.locator('.bracket [data-presence="out"]')).toHaveCount(1);

  const readyInput = page.locator('.bracket .t-slot[data-presence="ready"] input').first();
  const outInput = page.locator('.bracket .t-slot[data-presence="out"] input').first();
  const readyWidth = await readyInput.evaluate((el) => el.getBoundingClientRect().width);
  const outWidth = await outInput.evaluate((el) => el.getBoundingClientRect().width);
  expect(Math.abs(readyWidth - outWidth)).toBeLessThan(2);

  for (const skin of SKINS) {
    await pickSkin(page, skin);
    await assertLandscapeSlot(page.locator('.bracket [data-presence="ready"]').first(), 'ready');
    await assertLandscapeSlot(page.locator('.bracket [data-presence="in"]').first(), 'in');
    await assertLandscapeSlot(page.locator('.bracket [data-presence="out"]').first(), 'out');
    const shot = skin.toLowerCase().replace(/[^a-z]+/g, '-');
    await page.locator('.bracket [data-match-id="sf-0"]').screenshot({
      path: `/opt/cursor/artifacts/landscape-presence-${shot}.png`,
    });
  }

  await pickSkin(page, 'Advantage');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-testid="portrait-bracket-list"]')).toBeVisible();
  const portraitReady = page.locator('[data-testid="portrait-bracket-list"] [data-presence="ready"]').first();
  await expect(portraitReady.locator('.t-slot__rail')).toHaveCount(0);
  const chip = portraitReady.locator('.t-slot__chip--ready');
  await expect(chip).toBeVisible();
  const chipBox = await chip.boundingBox();
  const nameBox = await portraitReady.locator('input').boundingBox();
  expect(chipBox && nameBox).toBeTruthy();
  if (chipBox && nameBox) expect(chipBox.x).toBeGreaterThan(nameBox.x);
  const dq = portraitReady.locator('.t-mark--dq');
  if ((await dq.count()) > 0) {
    const dqBox = await dq.boundingBox();
    if (chipBox && dqBox) expect(overlaps(chipBox, dqBox)).toBe(false);
  }
  const portraitOut = page.locator('[data-testid="portrait-bracket-list"] [data-presence="out"]').first();
  await expect(portraitOut.locator('.t-slot__chip--out')).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/portrait-presence-unchanged.png' });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.bracket')).toBeVisible();
  const ready = page.locator('.bracket [data-presence="ready"]').first();
  await ready.locator('input').click();
  await expect(ready.locator('input')).toBeFocused();
  await ready.locator('.t-mark--win').scrollIntoViewIfNeeded();
  await ready.locator('.t-mark--win').click();
  await expect(page.locator('.outcome-pick--points')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('.sheet')).toHaveCount(0);
  const dqHit = await ready.locator('.t-mark--dq').evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top instanceof HTMLElement ? top.className : '';
  });
  expect(dqHit, 'DQ stays the top target, clear of the readiness badge').toContain('t-mark--dq');
  const back = page.locator('a.play-exit');
  await expect(back).toHaveAttribute('href', '/white');
  const backHit = await back.evaluate((link) => {
    const rect = link.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top instanceof HTMLElement ? top.className : '';
  });
  expect(backHit).toContain('play-exit');
});
