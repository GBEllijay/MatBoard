import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Download, type Locator, type Page } from '@playwright/test';

const ARTIFACTS = '/opt/cursor/artifacts';

function rankFile(stripes: number) {
  return {
    schemaVersion: 2,
    kind: 'student-progress-report',
    id: 'student-local',
    studentId: 'student-local',
    updatedAt: 4,
    profile: {
      id: 'student-local',
      displayName: 'Ada',
      gymName: 'Summit Jiu-Jitsu',
      belt: 'blue',
      startedOn: '2008-01-01',
      licenseSource: '',
    },
    rubric: { id: 'rubric-local', levels: [] },
    checklist: [],
    journal: [],
    calendar: [],
    goals: [],
    rank: {
      tapeCount: stripes,
      awardedOn: stripes === 0 ? '' : '2011-04-02',
      tapeDates: ['', '', '', ''],
      history: [],
      lineage: [],
    },
  };
}

async function paintOf(locator: Locator, pseudo = '') {
  return locator.evaluate((el, which) => {
    const style = which ? getComputedStyle(el, which) : getComputedStyle(el);
    return {
      background: style.backgroundColor,
      shadow: style.boxShadow,
      border: style.borderTopWidth === '0px' ? '' : style.borderTopStyle,
    };
  }, pseudo);
}

function expectEmpty(paint: { background: string; shadow: string; border: string }) {
  expect(paint.background).toBe('rgba(0, 0, 0, 0)');
  expect(paint.shadow.includes('inset') || paint.border === 'solid').toBe(true);
}

async function expectBlackBar(locator: Locator, pseudo = '') {
  const background = await locator.evaluate((el, which) => {
    return (which ? getComputedStyle(el, which) : getComputedStyle(el)).backgroundColor;
  }, pseudo);
  expect(background).toBe('rgb(18, 18, 20)');
}

async function storeStripes(page: Page, count: number) {
  await page.evaluate((stored) => {
    localStorage.setItem('matboard.studentEdition.v1', JSON.stringify(stored));
  }, rankFile(count));
}

async function expectWornBlueStripes(scope: Locator, count: number) {
  const mark = scope.locator('.s-belt-mark');
  await expect(mark).toHaveAttribute('data-belt', 'blue');
  await expect(mark).toHaveAttribute('data-system', 'adult');
  await expect(mark).toHaveAttribute('data-stripes', String(count));
  const bar = mark.locator('.belt__bar');
  const paint = await bar.evaluate((el) => {
    const style = getComputedStyle(el);
    return { image: style.backgroundImage, color: style.backgroundColor };
  });
  expect(paint.image).toContain('belt-weave.png');
  expect(paint.color).toBe('rgb(16, 16, 18)');
  const stripes = mark.locator('.stripe');
  await expect(stripes).toHaveCount(4);
  await expect(mark.locator('.stripe.is-on')).toHaveCount(count);
  for (let index = 0; index < 4; index += 1) {
    const tape = await stripes.nth(index).locator('.tape').evaluate((el) => {
      const style = getComputedStyle(el);
      return { background: style.backgroundColor, image: style.backgroundImage };
    });
    if (index < count) expect(tape.image).toContain('linear-gradient');
    else expect(tape.background).toBe('rgba(0, 0, 0, 0.22)');
  }
}

test('the main menu belt shows the worn blue stripes, and menu rails stay empty outlines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/student?student=1');

  for (const count of [0, 2, 4] as const) {
    await storeStripes(page, count);
    await page.goto('/student?student=1');
    const card = page.getByRole('link', { name: 'Rank & Progress', exact: true });
    await expect(card).toContainText(`Blue · ${count} stripe${count === 1 ? '' : 's'}`);
    await expect(card).toHaveCSS('font-family', /Inter/);
    await expect(card).toHaveAttribute('href', /\/student\/progress\?student=1$/);
    await expectWornBlueStripes(card, count);
    const jump = page.getByRole('link', { name: 'Current belt', exact: true });
    await expect(jump).toHaveAttribute('href', /\/student\/rank\?student=1#current$/);
    await page.screenshot({ path: `${ARTIFACTS}/stripe-skin-${count}-390.png` });
  }

  await page.goto('/student/progress?student=1');
  await expect(page.getByRole('heading', { name: 'Rank & Progress', exact: true })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Belt summary' });
  await expect(summary).toContainText('Blue belt · 4 stripes');
  await expect(summary.getByRole('link', { name: 'Current belt' })).toHaveCount(0);
  await expectWornBlueStripes(summary, 4);

  const rows = page.locator('a.s-row--belt');
  await expect(rows).toHaveCount(4);
  for (const row of await rows.all()) {
    const slots = row.locator('.belt-slot');
    await expect(slots).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) expectEmpty(await paintOf(slots.nth(index)));
    const skin = await row.locator('.belt-rail').evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        tape: style.getPropertyValue('--degree-tape').trim(),
        ink: style.getPropertyValue('--degree-bar-ink').trim(),
        weave: style.backgroundImage,
        rowWeave: getComputedStyle(el.parentElement ?? el).backgroundImage,
      };
    });
    expect(skin.tape).toBe('#121214');
    expect(skin.ink).toBe('#121214');
    expect(skin.weave).toContain('belt-weave.png');
    expect(skin.rowWeave).toContain('belt-weave.png');
  }
  await page.screenshot({ path: `${ARTIFACTS}/stripe-skin-rail-390.png`, fullPage: true });

  await page.goto('/student/competitor?student=1');
  const hero = page.getByRole('region', { name: 'Belt rank' });
  await expect(hero).toContainText('4 stripes');
  await expectBlackBar(hero.locator('.arena-stripes'));
  const marks = hero.locator('.arena-stripes span');
  await expect(marks).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) expectEmpty(await paintOf(marks.nth(index)));

  await page.goto('/student/rank?student=1');
  const stripe = page.getByRole('button', { name: 'Stripe 4', exact: true });
  await expect(stripe).toHaveAttribute('aria-pressed', 'true');
  const buttonPaint = await stripe.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(buttonPaint).toBe('rgba(0, 0, 0, 0)');
  expectEmpty(await paintOf(stripe, '::before'));
  await expectBlackBar(page.locator('.rank-rung--blue .rank-slots'), '::before');
  const box = await stripe.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test('an undated stripe counts, can gain and lose a date, and survives backup', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/student/rank?student=1');
  await page.getByRole('button', { name: 'Stripe 1', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stripe 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Stripe 2', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.rank-stripe-date')).toHaveCount(0);
  await expect(page.getByText('1 stripe of 4')).toBeVisible();
  await expect(page.getByText('Invalid Date')).toHaveCount(0);

  await page.getByRole('button', { name: 'Stripe 1', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Stripe 1 details' });
  await expect(editor).toBeVisible();
  const date = editor.getByLabel('Stripe 1 date');
  await expect(date).toHaveJSProperty('required', false);
  await expect(date).toHaveValue('');
  await expect(editor.getByText('No date')).toHaveCount(0);
  await expect(editor.getByText('Invalid Date')).toHaveCount(0);
  await date.fill('2019-03-14');
  await expect(editor.getByText('Date 2019-03-14.')).toBeVisible();
  await expect(page.locator('.rank-stripe-date')).toHaveText('2019-03-14');
  await editor.getByRole('button', { name: 'Remove date', exact: true }).click();
  await expect(date).toHaveValue('');
  await expect(page.locator('.rank-stripe-date')).toHaveCount(0);
  await expect(editor.getByText('No date')).toHaveCount(0);
  await expect(editor.getByText('Invalid Date')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stripe 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `${ARTIFACTS}/stripe-undated-rank-390.png` });

  await page.goto('/student?student=1');
  await expect(page.getByRole('link', { name: 'Rank & Progress', exact: true })).toContainText('White · 1 stripe');

  await page.goto('/student/print/progress?student=1');
  const report = page.getByRole('article', { name: 'Progress report' });
  await expect(report.getByText('Stripe 1', { exact: true })).toBeVisible();
  await expect(report.getByText(/^Stripe 1:/)).toHaveCount(0);
  await expect(report.getByText('Invalid Date')).toHaveCount(0);
  await expect(report.getByText('Stripes: 1')).toBeVisible();

  const downloads: Download[] = [];
  page.on('download', (download) => {
    downloads.push(download);
  });
  await page.goto('/student/connections?student=1');
  await page.getByRole('button', { name: 'Download student packet (.advantage)', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved on this device');
  await expect.poll(() => downloads.length).toBe(1);
  await page.getByRole('button', { name: 'Download spreadsheet (.csv)', exact: true }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const packetDownload = downloads.find((download) => download.suggestedFilename().endsWith('.advantage'));
  const csv = downloads.find((download) => download.suggestedFilename().endsWith('.csv'));
  expect(packetDownload && csv).toBeTruthy();
  const csvBody = readFileSync(await csv!.path(), 'utf8');
  expect(csvBody).not.toContain('Invalid Date');
  expect(csvBody).not.toContain('No date');
  expect(csvBody).toContain('white');
  const packet = JSON.parse(readFileSync(await packetDownload!.path(), 'utf8')) as {
    createdAt: string;
    sections: {
      'bundle:default': {
        journal: { rank?: { tapeCount?: number; tapeDates?: string[] } };
        assessment: unknown;
        scouting: unknown;
        rankPhotos: unknown;
        bracketPhotos: unknown;
        coachPlan: unknown;
        coachFeedback: unknown;
        films: unknown;
        profile: { id: string; name: string };
      };
    };
  };
  const bundle = packet.sections['bundle:default'];
  expect(bundle.journal.rank?.tapeCount).toBe(1);
  expect(bundle.journal.rank?.tapeDates?.[0]).toBe('');

  await page.goto('/student/rank?student=1');
  await page.getByRole('button', { name: 'Stripe 1', exact: true }).click();
  await page.getByRole('button', { name: 'Take off Stripe 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stripe 1', exact: true })).toHaveAttribute('aria-pressed', 'false');

  await page.goto('/student/connections?student=1');
  await page.getByLabel('Restore from backup').setInputFiles(await packetDownload!.path());
  await page.getByRole('button', { name: 'Replace this device', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('replaced');
  await page.goto('/student/rank?student=1');
  await expect(page.getByRole('button', { name: 'Stripe 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.rank-stripe-date')).toHaveCount(0);
  await expect(page.getByText('1 stripe of 4')).toBeVisible();
  await expect(page.getByText('Invalid Date')).toHaveCount(0);

  delete bundle.journal.rank?.tapeDates;
  const olderPath = '/tmp/older-undated-stripe-backup.json';
  writeFileSync(
    olderPath,
    JSON.stringify({
      advantage: 'student-journal-backup',
      version: 1,
      exportedAt: packet.createdAt,
      report: bundle.journal,
      assessment: bundle.assessment,
      scouting: bundle.scouting,
      rankPhotos: bundle.rankPhotos,
      bracketPhotos: bundle.bracketPhotos,
      coachPlan: bundle.coachPlan,
      coachFeedback: bundle.coachFeedback,
      films: bundle.films,
      profile: bundle.profile,
    }),
  );
  await page.goto('/student/connections?student=1');
  await page.getByLabel('Restore from backup').setInputFiles(olderPath);
  await page.getByRole('button', { name: 'Replace this device', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('replaced');
  await page.goto('/student?student=1');
  await expect(page.getByRole('link', { name: 'Rank & Progress', exact: true })).toContainText('White · 1 stripe');
  const after = await page.evaluate(() => localStorage.getItem('matboard.studentEdition.v1') ?? '');
  expect(after).toContain('"tapeCount":1');
  expect(after).not.toContain('Invalid Date');
});
