import { expect, test } from '@playwright/test';

const ROWS = [
  ['Mat Burns', 'Harbor Gym', '170', 'Adult', '29', 'Purple'],
  ['Justin Fulgard', 'Eastside Club', '185', 'Adult', '32', 'Brown'],
  ['Brittney Slicer', 'Riverside', '125', 'Adult', '26', 'Blue'],
  ['Landon Topp', 'Kids Academy', '75', 'Youth', '12', 'Green'],
  ['Flo Rolles', 'Roll Rite', '145', 'Adult', '31', 'Black'],
  ['Sydney Barr', 'Open Mat', '135', 'Adult', '27', 'Purple'],
  ['Neonne Bellay', 'Westgate', '140', 'Masters', '41', 'Brown'],
  ['Kip E. Skape', 'Blue Roof Gym', '205', 'Masters', '44', 'Black'],
  ['Barry M. Bolo', 'Eastside Club', '160', 'Adult', '34', 'Blue'],
  ['Ezekiel Tapper', 'Cedar Hill', '175', 'Adult', '22', 'White'],
  ['Merrick Khana', 'Riverside', '168', 'Adult', '30', 'Purple'],
  ['Rodney Shields', 'Roll Rite', '190', 'Masters', '38', 'Brown'],
  ['Finn Ishur', 'Kids Academy', '70', 'Youth', '11', 'Grey'],
  ['Kay Gard', 'Kids Academy', '62', 'Youth', '9', 'Yellow'],
  ['Anne Cullock', 'Kids Academy', '78', 'Youth', '13', 'Orange'],
] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript((rows) => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem(
      'matboard.bracketRoster.v1',
      JSON.stringify({
        version: 1,
        entries: rows.map((row, index) => ({
          id: `e2e-${index}`,
          name: row[0],
          gym: row[1],
          weight: row[2],
          division: row[3],
          age: row[4],
          rank: row[5],
        })),
      }),
    );
  }, ROWS);
});

test('the Bracket Roster spreadsheet scrolls inside a short sheet and stays editable', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 900 });
  await page.goto('/white/bracket-roster');
  const scroller = page.locator('.bracket-roster__sheet-scroll');
  await expect(scroller).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show all' })).toHaveCount(0);

  const metrics = await scroller.evaluate((el) => {
    const data = el.querySelector('tbody tr')!.getBoundingClientRect().height;
    return {
      client: el.clientHeight,
      scroll: el.scrollHeight,
      more: el.getAttribute('data-more'),
      visibleData: (el.clientHeight - el.querySelector('thead')!.getBoundingClientRect().height) / data,
    };
  });
  expect(metrics.scroll).toBeGreaterThan(metrics.client + 8);
  expect(metrics.more).toBe('true');
  expect(metrics.visibleData).toBeGreaterThanOrEqual(6);
  expect(metrics.visibleData).toBeLessThanOrEqual(8);

  await scroller.evaluate((el) => {
    el.scrollTop = 70;
  });
  const stuck = await scroller.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const letter = el.querySelector('thead tr:first-child th')!.getBoundingClientRect();
    const name = el.querySelector('.names-sheet__head-row td')!.getBoundingClientRect();
    const first = el.querySelector('tbody tr td')!.getBoundingClientRect();
    return {
      letter: letter.top - top,
      name: name.top - top,
      first: first.top - top,
    };
  });
  expect(stuck.letter).toBeLessThan(2);
  expect(stuck.name).toBeGreaterThan(stuck.letter + 16);
  expect(stuck.name).toBeLessThan(40);
  expect(stuck.first).toBeLessThan(stuck.name);

  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.getByLabel('Edit Anne Cullock').fill('Anne Cullock Jr');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(scroller.getByRole('cell', { name: 'Anne Cullock Jr' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fill bracket' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Jump to A' })).toBeVisible();
});

test('the White hub Bracket Roster card uses a compact still and stays as tall as Brackets', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/white');
  const roster = page.locator('#bracket-roster');
  const shot = roster.locator('.bracket-roster-preview--shot img');
  await expect(shot).toHaveAttribute('src', '/white/bracket-roster.jpg');
  await expect(shot).toHaveAttribute('width', '1280');
  await expect(shot).toHaveAttribute('height', '720');
  await expect(roster.locator('form, input')).toHaveCount(0);
  await expect(roster.getByText('Add to Bracket Roster')).toHaveCount(0);
  const loaded = await shot.evaluate((img) => (
    img instanceof HTMLImageElement && img.naturalWidth === 1280 && img.naturalHeight === 720
  ));
  expect(loaded).toBe(true);
  const brackets = page.locator('#brackets');
  await expect(brackets.getByText('Placeholder image. Final photo next week.')).toHaveCount(0);
  const bracketShot = brackets.locator('[data-brackets-shot="true"] img');
  await expect(bracketShot).toHaveAttribute('src', '/white/brackets-advantage.jpg');
  const bracketLoaded = await bracketShot.evaluate((img) => (
    img instanceof HTMLImageElement && img.naturalWidth === 1280 && img.naturalHeight === 720
  ));
  expect(bracketLoaded).toBe(true);
  const heights = await page.evaluate(() => {
    for (const id of ['#brackets', '#bracket-roster', '#scoreboard', '#round-timer']) {
      const card = document.querySelector(id);
      if (card instanceof HTMLElement) card.style.alignSelf = 'start';
    }
    const box = (sel: string) => Math.round(document.querySelector(sel)!.getBoundingClientRect().height);
    return {
      brackets: box('#brackets'),
      roster: box('#bracket-roster'),
      scoreboard: box('#scoreboard'),
      rounds: box('#round-timer'),
    };
  });
  expect(Math.abs(heights.roster - heights.brackets)).toBeLessThanOrEqual(80);
  await page.locator('#bracket-roster').screenshot({ path: '/opt/cursor/artifacts/hub-roster-card.png' });
});
