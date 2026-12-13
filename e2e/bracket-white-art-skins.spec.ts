import { expect, test, type Page } from '@playwright/test';

/**
 * White bracket art skins (owner, 12 Dec 2026): Brasil, Calçadão, Woodblock, Reggae, Visionary and Mech Battle
 * are open on White (website and iPhone app). Every other polished skin stays Media Edition and above.
 */

const ART = [
  { label: 'Brasil', slug: 'brasil' },
  { label: 'Calçadão', slug: 'calcadao' },
  { label: 'Woodblock', slug: 'woodblock' },
  { label: 'Reggae', slug: 'reggae' },
  { label: 'Visionary', slug: 'visionary' },
  { label: 'Mech Battle', slug: 'mech-battle' },
] as const;

async function whiteOnly(page: Page) {
  await page.clock.install({ time: new Date('2026-11-01T15:00:00Z') });
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
    localStorage.setItem('matboard.bracketTheme.v1', 'bright');
    localStorage.setItem('matboard.kidsScoreboard.v1', JSON.stringify({ enabled: false, skin: 'dinos', mascot: true }));
  });
}

async function openSkins(page: Page) {
  const skins = page.getByRole('button', { name: /^Skins/ });
  if (!(await skins.isVisible())) await page.getByRole('button', { name: /show menu/i }).click();
  await skins.click();
  const picker = page.locator('.kids-skin__picker');
  await expect(picker).toBeVisible();
  return picker;
}

async function pick(page: Page, label: string) {
  const picker = await openSkins(page);
  await picker.getByRole('radio', { name: label }).click();
  await expect(page.locator('.kids-skin__picker')).toHaveCount(0);
}

test('White lists the six art skins, paints each one, and switches back to Podium and kids skins', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await whiteOnly(page);
  await page.goto('/white/brackets?from=white');
  await expect(page.locator('main.tournament')).toBeVisible();

  const picker = await openSkins(page);
  for (const label of ['Advantage', 'Dark', 'Podium & Mat Strip', ...ART.map((s) => s.label), 'Dinos']) {
    await expect(picker.getByRole('radio', { name: label }), label).toHaveCount(1);
  }
  // Other polished skins stay behind Media Edition.
  for (const label of ['Heavy Metal', 'Psychedelic', 'Arcade Fighter', 'Kids Arcade', 'Stage']) {
    await expect(picker.getByRole('radio', { name: label }), label).toHaveCount(0);
  }
  await page.keyboard.press('Escape');

  for (const { label, slug } of ART) {
    await pick(page, label);
    const main = page.locator('main.tournament');
    await expect(main, label).toHaveClass(new RegExp(`bskin-${slug}`));
    await expect.poll(() => page.locator('.bskin-deco .bg').evaluate((el) => getComputedStyle(el).backgroundImage), label).toContain('.webp');
    // The bracket keeps working under the art: names are typeable.
    await expect(page.locator('main.tournament .t-slot input').first()).toBeVisible();
    // Back to an existing theme and to a kids skin, then forward again.
    await pick(page, 'Podium & Mat Strip');
    await expect(main).toHaveClass(/tournament--podium/);
    await pick(page, 'Dinos');
    await expect(main).toHaveClass(/tournament--kids/);
  }
});

test('the check badge on the chosen skin sits on the thumbnail and never covers a skin name', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await whiteOnly(page);
  await page.goto('/white/brackets?from=white');
  await expect(page.locator('main.tournament')).toBeVisible();
  for (const label of ['Podium & Mat Strip', 'Mech Battle', 'Calçadão', 'Advantage']) {
    await pick(page, label);
    const picker = await openSkins(page);
    const tile = picker.getByRole('radio', { name: label });
    await expect(tile).toHaveAttribute('aria-checked', 'true');
    const name = await tile.locator('span').last().boundingBox();
    const badge = await tile.evaluate((el) => {
      const s = getComputedStyle(el, '::after');
      const r = el.getBoundingClientRect();
      return { top: parseFloat(s.top), right: parseFloat(s.right), size: parseFloat(s.width), tileTop: r.top, tileLeft: r.left, tileWidth: r.width };
    });
    const nameBox = name!;
    // The badge is pinned to the top of the tile, so its bottom edge stays above the name.
    const badgeBottom = badge.tileTop + badge.top + badge.size;
    expect(badgeBottom, label).toBeLessThanOrEqual(nameBox.y + 1);
    await page.keyboard.press('Escape');
  }
});
