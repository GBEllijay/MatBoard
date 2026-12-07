import { expect, test, type Page } from '@playwright/test';

const ROSTER = {
  version: 1,
  entries: [
    { id: 'mat', name: 'Mat Burns', gym: 'Harbor Gym', weight: '170', division: 'Adult', age: '29', rank: 'Purple', checkedIn: true, ready: true, madeWeight: true },
    { id: 'justin', name: 'Justin Fulgard', gym: 'Eastside Club', weight: '185', division: 'Adult', age: '32', rank: 'Brown', checkedIn: true, ready: true, madeWeight: false },
    { id: 'brittney', name: 'Brittney Slicer', gym: 'Riverside', weight: '125', division: 'Adult', age: '26', rank: 'Blue', checkedIn: true, ready: true, madeWeight: true },
    { id: 'neonne', name: 'Neonne Bellay', gym: 'Westgate', weight: '140', division: 'Masters', age: '41', rank: 'Brown', checkedIn: true, ready: false, madeWeight: true },
    { id: 'flo', name: 'Flo Rolles', gym: 'Roll Rite', weight: '145', division: 'Adult', age: '31', rank: 'Black', checkedIn: true, ready: true, madeWeight: true },
    { id: 'sydney', name: 'Sydney Barr', gym: 'Harbor Gym', weight: '135', division: 'Adult', age: '27', rank: 'Purple', checkedIn: true, ready: true, madeWeight: true },
    { id: 'kip', name: 'Kip E. Skape', gym: 'Blue Roof Gym', weight: '205', division: 'Masters', age: '44', rank: '', checkedIn: true, ready: false, madeWeight: true },
    { id: 'landon', name: 'Landon Topp', gym: 'Kids Academy', weight: '75', division: 'Youth', age: '12', rank: 'Green', checkedIn: false, ready: false, madeWeight: false },
  ],
};

async function unlock(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
    localStorage.setItem('matboard.bracketRoster.v1', JSON.stringify(roster));
  }, ROSTER);
}

test('roster cards and portrait bracket variants at 390x844', async ({ page }) => {
  await unlock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/white/bracket-roster');
  await expect(page.getByRole('heading', { name: 'Bracket Roster' })).toBeVisible();
  await page.getByRole('button', { name: 'Weigh-ins' }).click();
  await expect(page.getByRole('button', { name: 'Weigh-ins' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Weigh-in weight').first()).toBeVisible();
  const justin = page.locator('[data-testid="bracket-roster-card"]').filter({ hasText: 'Justin Fulgard' });
  await justin.scrollIntoViewIfNeeded();
  await expect(justin.getByRole('button', { name: 'Justin Fulgard ready' })).toBeVisible();
  await expect(justin.getByText('Missed weight')).toBeVisible();
  const landon = page.locator('[data-testid="bracket-roster-card"]').filter({ hasText: 'Landon Topp' });
  await expect(landon.getByRole('button', { name: 'Check in Landon Topp' })).toBeVisible();
  await expect(landon.getByRole('button', { name: 'Mark Landon Topp ready' })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-checkin-ready-390x844.png' });

  await page.goto('/white/brackets?from=white');
  await expect(page.locator('[data-testid="portrait-bracket-list"]')).toBeVisible();
  if ((await page.locator('main').getAttribute('data-weigh-ins')) !== 'on') {
    await page.getByRole('button', { name: 'Weigh-ins' }).click();
  }
  await expect(page.locator('main')).toHaveAttribute('data-weigh-ins', 'on');
  await page.getByRole('button', { name: /^16$/ }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '8', exact: true }).click();
  await expect(page.getByText(/Placed \d+ from the Bracket Roster/)).toBeVisible();
  await expect(page.getByText(/Placed \d+ from the Bracket Roster/)).toBeHidden({ timeout: 5000 });

  const bye = page.locator('[data-match-id="qf-0"]');
  await expect(bye.locator('.t-slot__bye')).toHaveText('BYE');
  await expect(bye.locator('[data-presence="ready"]')).toHaveCount(1);

  const decided = page.locator('[data-match-id="qf-1"]');
  await decided.locator('.t-mark--win').nth(1).click();
  await page.getByRole('button', { name: /^Points/ }).click();
  await expect(decided).toHaveAttribute('data-dot', 'done');

  const half = page.locator('[data-match-id="qf-2"]');
  await expect(half).toHaveAttribute('data-dot', 'hot');
  await expect(half.locator('[data-presence="ready"]')).toHaveCount(1);
  await expect(half.locator('[data-presence="in"]')).toHaveCount(1);
  await expect(half.locator('[aria-label="Missed weight"]')).toHaveCount(1);

  const both = page.locator('[data-match-id="qf-3"]');
  await expect(both).toHaveAttribute('data-dot', 'ready');
  await expect(both.locator('.t-slot--blue')).toBeVisible();
  await expect(both.locator('.t-slot--white')).toBeVisible();
  await expect(both.locator('.bracket-list__meta')).toContainText('Adult');
  const saved = await page.evaluate(() => localStorage.getItem('matboard.tournament.v1') ?? '');
  expect(saved).toContain('Justin Fulgard');
  expect(saved).toContain('"weighIns":true');

  const shots: { file: string; search: string }[] = [
    { file: 'portrait-bracket-default-390x844.png', search: 'from=white' },
    { file: 'portrait-bracket-finals-navy-390x844.png', search: 'from=white&finals=navy' },
    { file: 'portrait-bracket-cards-compact-390x844.png', search: 'from=white&cards=compact' },
    { file: 'portrait-bracket-navy-compact-390x844.png', search: 'from=white&finals=navy&cards=compact' },
  ];

  for (const shot of shots) {
    await page.evaluate((search) => {
      window.history.pushState({}, '', `/white/brackets?${search}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, shot.search);
    await expect(page.locator('[data-testid="portrait-bracket-list"]')).toBeVisible();
    const list = page.locator('[data-testid="portrait-bracket-list"]');
    if (shot.search.includes('finals=navy')) {
      await expect(page.locator('main')).toHaveAttribute('data-preview-finals', 'navy');
      await expect(list.locator('.t-match--finals-navy')).toBeVisible();
      await expect(list.locator('.bracket__medal')).toBeVisible();
    } else {
      await expect(page.locator('main')).toHaveAttribute('data-preview-finals', 'gold');
      await expect(list.locator('.t-match--finals-navy')).toHaveCount(0);
    }
    if (shot.search.includes('cards=compact')) {
      await expect(page.locator('main')).toHaveAttribute('data-preview-cards', 'compact');
      await expect(list.locator('[data-match-id="qf-1"]')).toHaveAttribute('data-folded', 'true');
      await expect(list.locator('[data-match-id="qf-1"] .t-mark--win')).toHaveCount(0);
      await expect(list.locator('[data-match-id="qf-2"] .t-score')).toBeVisible();
      await expect(list.locator('[data-match-id="qf-1"] .t-slot--muted')).toBeVisible();
    } else {
      await expect(page.locator('main')).toHaveAttribute('data-preview-cards', 'full');
      await expect(list.locator('[data-match-id="qf-1"] .t-mark--win')).toHaveCount(2);
    }
    if (shot.search.includes('finals=navy')) {
      await list.locator('.bracket__champ').evaluate((el) => el.scrollIntoView({ block: 'end', inline: 'nearest' }));
    } else {
      await list.locator('[data-match-id="qf-0"]').evaluate((el) => el.scrollIntoView({ block: 'start', inline: 'nearest' }));
    }
    await page.screenshot({ path: `/opt/cursor/artifacts/${shot.file}` });
  }
});
