import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 844 };
const NOTES_KEY = 'matboard.coach.trainingNotes.v1';
const LONG1 =
  'Grip the sleeve at the wrist and the collar at the shoulder. Break their posture by pulling the head down while your knees pinch the ribs. Open your guard, put one foot on the hip, swing the other leg across the face, and pinch the knees together as you lift the hips. Keep the thumb up and finish by bringing your knees to your chest. If they posture up early, switch to the triangle or the omoplata instead of forcing it.';
const LONG2 =
  'From the mount, slide your knee up toward the armpit and trap the arm with your shin. Post your hand by their head, step the other leg over, and sit back with the arm across your hips. Keep your knees tight so they cannot pull the elbow free, then finish with the hips up.';

async function seed(page: Page) {
  // The old on-device unlock stopped working on Dec 12 2026, so run the clock before that.
  await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
  await page.addInitScript(
    ({ key, l1, l2 }) => {
      localStorage.setItem('advantage.whiteUnlocked', '1');
      localStorage.setItem('advantage.coachUnlocked', '1');
      localStorage.setItem('advantage.proUnlocked', '1');
      const base = {
        version: 1,
        coachName: 'Justin',
        classDesignation: 'GB1',
        classTime: '6:00 PM',
        intro: 'Closed guard armbar.',
        introExpected: '',
        warmupNote: 'Shrimps and hip escapes.',
        warmupExpected: '',
        specificNote: '',
        specificExpected: '',
        cooldownNote: '',
        cooldownExpected: '',
        closing: 'Bow.',
      };
      const plan = {
        ...base,
        id: 'plan-a',
        lessonTitle: 'Armbar day',
        techniques: [
          { id: 'tech-1', slotId: 'slot-1', title: 'Armbar from the mount', notes: l1, expected: '10 min', waterBreak: false },
          { id: 'tech-2', slotId: 'slot-2', title: 'Armbar from closed guard', notes: l2, expected: '10 min', waterBreak: false },
          { id: 'tech-3', slotId: 'slot-3', title: '', notes: '', expected: '', waterBreak: false },
        ],
        games: [{ id: 'game-1', title: 'King of the hill', notes: 'Winner stays on top.', expected: '', waterBreak: false }],
      };
      const other = {
        ...base,
        id: 'plan-b',
        lessonTitle: 'Second class',
        techniques: [{ id: 'tech-b1', slotId: 'slot-b1', title: 'Knee cut', notes: 'Cut the knee across.', expected: '', waterBreak: false }],
      };
      localStorage.setItem(key, JSON.stringify({ version: 3, days: { '2026-12-01': { plans: [plan, other] } } }));
    },
    { key: NOTES_KEY, l1: LONG1, l2: LONG2 },
  );
}

async function openPresenter(page: Page, path = '/notes?from=coach') {
  await page.setViewportSize(PHONE);
  await seed(page);
  await page.goto(path);
  await expect(page.locator('.focus-shell')).toBeVisible();
}

test('presenter view: Edit plan opens the editor for the same class plan', async ({ page }) => {
  await openPresenter(page);
  const edit = page.getByRole('button', { name: 'Edit plan', exact: true });
  await expect(edit).toBeVisible();
  const box = await edit.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.y + box!.height).toBeLessThan(PHONE.height / 2);

  // Switch to the second class plan, then edit: the editor must open that same plan.
  await page.locator('.notes__class-btn', { hasText: 'Second class' }).click();
  await expect(page.locator('.focus-shell__title')).toHaveText('Second class');
  await edit.click();
  await expect(page.locator('.focus-shell')).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes\?class=plan-b$/);
  await expect(page.getByRole('button', { name: 'Add technique', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Technique / Drill 1', exact: true })).toBeVisible();
});

test('presenter view: full technique notes, no cut-off and no Show more', async ({ page }) => {
  await openPresenter(page);
  const summary = page.locator('.focus-shell__summary');
  await expect(summary.locator('.focus-shell__summary-title')).toHaveText('Armbar from the mount');
  await expect(summary.locator('.focus-shell__summary-text')).toHaveText(LONG1);
  await expect(summary.getByRole('button', { name: /Show more|Show less/ })).toHaveCount(0);
  await expect(page.getByText('…')).toHaveCount(0);

  const rows = page.locator('.focus-outline .focus-row');
  const first = rows.filter({ hasText: 'Armbar from the mount' });
  await expect(first.locator('.focus-row__notes')).toHaveText(LONG1);
  const second = rows.filter({ hasText: 'Armbar from closed guard' });
  await expect(second.locator('.focus-row__notes')).toHaveText(LONG2);
  await expect(page.locator('.focus-outline')).not.toContainText('…');
});

test('presenter view: labels say which technique or game is showing', async ({ page }) => {
  await openPresenter(page);
  const kind = page.locator('[data-focus-summary-kind]');
  await expect(kind).toHaveText('Technique / Drill 1');
  await page.getByRole('button', { name: 'Next technique', exact: true }).click();
  await expect(page.locator('.focus-shell__summary-title')).toHaveText('Armbar from closed guard');
  await expect(kind).toHaveText('Technique / Drill 2');

  const rows = page.locator('.focus-outline .focus-row');
  await expect(rows.filter({ hasText: 'Armbar from the mount' }).locator('[data-focus-row-kind]')).toHaveText('Technique / Drill 1');
  await expect(rows.filter({ hasText: 'Armbar from closed guard' }).locator('[data-focus-row-kind]')).toHaveText('Technique / Drill 2');
  // An untitled technique already reads "Technique / Drill 3", so it is not repeated.
  await expect(rows.filter({ hasText: 'Technique / Drill 3' }).locator('[data-focus-row-kind]')).toHaveCount(0);
});

test('presenter view: existing controls still work', async ({ page }) => {
  await openPresenter(page);
  await expect(page.getByRole('button', { name: 'More', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.locator('.focus-shell__more-panel')).toBeVisible();
  await page.getByRole('button', { name: 'More', exact: true }).click();

  const step = page.locator('[data-focus-step]');
  await expect(step).toHaveText('Technique 1 of 3');
  await page.getByRole('button', { name: 'Next technique', exact: true }).click();
  await expect(step).toHaveText('Technique 2 of 3');
  await page.getByRole('button', { name: 'Previous technique', exact: true }).click();
  await expect(step).toHaveText('Technique 1 of 3');

  await expect(page.getByRole('button', { name: 'Hide screen', exact: true })).toBeVisible();
  const modes = page.getByRole('radiogroup', { name: 'What the hidden screen shows' });
  for (const mode of ['Logo', 'Schedule', 'Black']) await expect(modes.getByRole('radio', { name: mode, exact: true })).toBeVisible();

  for (const tab of ['Videos', 'Details', 'Plan']) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  await expect(page.getByRole('radio', { name: 'Adult class', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Kids class', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Today', exact: false }).first()).toBeVisible();

  // Day list rows still jump the stage to that technique.
  await page.locator('.focus-outline .focus-row').filter({ hasText: 'Armbar from closed guard' }).click();
  await expect(step).toHaveText('Technique 2 of 3');
});

test('editor at /notes is unchanged and has no Edit plan button', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page);
  await page.goto('/notes');
  await expect(page.getByRole('button', { name: 'Add technique', exact: true })).toBeVisible();
  await expect(page.locator('.focus-shell')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit plan', exact: true })).toHaveCount(0);
});
