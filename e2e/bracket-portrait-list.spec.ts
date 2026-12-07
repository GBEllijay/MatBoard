import { expect, test, type Page } from '@playwright/test';

const NAMES = [
  'Mat Burns',
  'Justin Fulgard',
  'Brittney Slicer',
  'Landon Topp',
  'Flo Rolles',
  'Sydney Barr',
  'Neonne Bellay',
  'Kip E. Skape',
  'Barry M. Bolo',
  'Ezekiel Tapper',
  'Merrick Khana',
  'Rodney Shields',
  'Finn Ishur',
  'Kay Gard',
  'Anne Cullock',
];

const PLAY_ORDER = [
  ...Array.from({ length: 8 }, (_, index) => `r16-${index}`),
  ...Array.from({ length: 4 }, (_, index) => `qf-${index}`),
  'sf-0',
  'sf-1',
  'final-0',
];

async function unlock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
  });
}

function overlaps(
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number },
) {
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

test('portrait 390x844 lists a 16-person bracket in play order without overlap', async ({ page }) => {
  await unlock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/white/bracket-roster');
  await page.getByRole('button', { name: 'Load sample list' }).click();
  await expect(page.getByText('Loaded 15 sample competitors.')).toBeVisible();
  for (const name of NAMES) {
    await page.getByRole('button', { name: `Check in ${name}`, exact: true }).click();
  }

  await page.goto('/white/brackets?from=white');
  await expect(page.locator('[data-testid="portrait-bracket-list"]')).toBeVisible();
  await expect(page.locator('.bracket')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fill from Bracket Roster' }).click();

  const list = page.locator('[data-testid="portrait-bracket-list"]');
  await expect(list.locator('.bracket-list__round')).toHaveText([
    'Round of 16',
    'Quarterfinals',
    'Semifinals',
    'Finals',
    'Champion',
  ]);
  await expect(list.locator('[data-match-id]')).toHaveCount(PLAY_ORDER.length);
  const ids = await list.locator('[data-match-id]').evaluateAll((els) => els.map((el) => el.getAttribute('data-match-id')));
  expect(ids).toEqual(PLAY_ORDER);
  await expect(list.locator('[data-match-id="r16-2"] .bracket-list__round-bit')).toHaveText('R16');
  await expect(list.locator('[data-match-id="r16-2"] .bracket-list__match-bit')).toHaveText('Match 3');
  await expect(list.locator('.t-slot__bye')).toHaveCount(1);
  await expect(list.locator('.t-slot__bye')).toHaveText('BYE');

  const byeId = await list.locator('.t-match--bye').getAttribute('data-match-id');
  const toPlay = PLAY_ORDER.filter((id) => id.startsWith('r16-') && id !== byeId).slice(0, 3);
  expect(toPlay).toHaveLength(3);
  for (const id of toPlay) {
    const card = list.locator(`[data-match-id="${id}"]`);
    const win = card.locator('.t-mark--win').first();
    const dq = card.locator('.t-mark--dq').first();
    const score = card.locator('button.t-score');
    await win.scrollIntoViewIfNeeded();
    const winBox = await win.boundingBox();
    const dqBox = await dq.boundingBox();
    const scoreBox = await score.boundingBox();
    expect(winBox && winBox.width >= 44 && winBox.height >= 44).toBeTruthy();
    expect(dqBox && dqBox.width >= 44 && dqBox.height >= 44).toBeTruthy();
    expect(scoreBox && scoreBox.width >= 44 && scoreBox.height >= 44).toBeTruthy();
    const name = await card.locator('input').first().inputValue();
    expect(name.trim().length).toBeGreaterThan(0);
    await win.click();
    await page.getByRole('button', { name: /^Points/ }).click();
    await expect(list.locator(`input[value="${name}"]`)).toHaveCount(2);
  }

  const lastId = toPlay[2];
  const lastWinner = await list.locator(`[data-match-id="${lastId}"] input`).first().inputValue();
  await page.getByRole('button', { name: 'Undo last result' }).click();
  await expect(list.locator(`input[value="${lastWinner}"]`)).toHaveCount(1);
  await list.locator(`[data-match-id="${lastId}"] .t-mark--win`).first().click();
  await page.getByRole('button', { name: /^Points/ }).click();
  await expect(list.locator(`input[value="${lastWinner}"]`)).toHaveCount(2);

  const boxes = await list.locator('[data-match-id], .bracket__champ').evaluateAll((els) =>
    els.map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-match-id') || 'champion',
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    }),
  );
  expect(boxes.length).toBe(PLAY_ORDER.length + 1);
  for (const box of boxes) {
    expect(box.height, box.id).toBeGreaterThan(40);
    expect(box.width, box.id).toBeGreaterThan(240);
    expect(box.width, box.id).toBeLessThanOrEqual(390);
    expect(box.left, box.id).toBeGreaterThanOrEqual(-1);
    expect(box.right, box.id).toBeLessThanOrEqual(391);
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      expect(overlaps(boxes[i], boxes[j]), `${boxes[i].id} overlaps ${boxes[j].id}`).toBe(false);
    }
  }

  await list.locator('[data-match-id="r16-0"]').evaluate((el) => el.scrollIntoView({ block: 'start', inline: 'nearest' }));
  await page.screenshot({ path: '/opt/cursor/artifacts/portrait-bracket-390x844-round-of-16.png' });
  const finals = list.locator('[data-match-id="final-0"]');
  await finals.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect(finals).toBeVisible();
  await expect(finals).toHaveClass(/t-match--final/);
  await expect(finals.getByText('Championship match')).toBeVisible();
  await expect(finals.getByText('Finals', { exact: true })).toBeVisible();
  const finalsBox = await finals.boundingBox();
  expect(finalsBox).toBeTruthy();
  const visibleTop = Math.max(0, finalsBox!.y);
  const visibleBottom = Math.min(844, finalsBox!.y + finalsBox!.height);
  expect(visibleBottom - visibleTop).toBeGreaterThan(120);
  await page.screenshot({ path: '/opt/cursor/artifacts/portrait-bracket-390x844-finals.png' });

  await page.getByRole('button', { name: /^16$/ }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '8', exact: true }).click();
  await expect(list.locator('.bracket-list__round')).toHaveText(['Quarterfinals', 'Semifinals', 'Finals', 'Champion']);
  await page.getByRole('button', { name: /^8$/ }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '4', exact: true }).click();
  await expect(list.locator('.bracket-list__round')).toHaveText(['Semifinals', 'Finals', 'Champion']);
  await page.getByRole('button', { name: /^4$/ }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '3', exact: true }).click();
  await expect(list.locator('.bracket-list__round')).toHaveText(['Semifinal', 'Consolation', 'Finals', 'Champion']);
  await expect(list.locator('[data-match-id]')).toHaveText([/Semifinal/, /Consolation/, /Championship match/]);
});

test('landscape keeps the two-sided bracket tree', async ({ page }) => {
  await unlock(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/white/brackets?from=white');
  await expect(page.locator('.bracket')).toBeVisible();
  await expect(page.locator('.bracket__side--left')).toBeVisible();
  await expect(page.locator('.bracket__side--right')).toBeVisible();
  await expect(page.locator('[data-testid="portrait-bracket-list"]')).toHaveCount(0);
});
