import { expect, test, type Page } from '@playwright/test';

/**
 * Phone cards sit beside the A–Z rail. Checked In, Ready, Made weight, Edit,
 * and Remove have to stay inside the card border, with the label fully drawn.
 */
const ROSTER = {
  version: 1,
  entries: [
    {
      id: 'justin',
      name: 'Justin Fulgard',
      gym: 'Eastside Club',
      weight: '185',
      division: 'Adult',
      age: '32',
      rank: 'Brown',
      checkedIn: true,
      ready: true,
      madeWeight: true,
    },
    {
      id: 'mat',
      name: 'Mat Burns',
      gym: 'Harbor Gym',
      weight: '170',
      division: 'Adult',
      age: '29',
      rank: 'Purple',
      checkedIn: true,
      ready: false,
      madeWeight: false,
    },
  ],
};

const WIDTHS = [320, 360, 390, 430, 1280] as const;

type Box = { left: number; right: number; top: number; bottom: number };

type ButtonBox = Box & {
  text: string;
  scrollWidth: number;
  clientWidth: number;
  textOverflow: string;
};

type CardReport = {
  name: string;
  border: Box;
  nameTop: number;
  buttons: ButtonBox[];
  scrollWidth: number;
  clientWidth: number;
};

async function openRoster(page: Page, width: number, weighIns: boolean) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/white/bracket-roster');
  await expect(page.getByRole('heading', { name: 'Bracket Roster' })).toBeVisible();
  await expect(page.getByTestId('roster-index')).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Weigh-ins' });
  if ((await toggle.getAttribute('aria-pressed')) !== String(weighIns)) {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-pressed', String(weighIns));
}

async function cardReports(page: Page): Promise<{ cards: CardReport[]; docScroll: number; docClient: number }> {
  return page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid="bracket-roster-card"]')].map((card) => {
      const rect = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      const border = {
        left: rect.left + parseFloat(style.borderLeftWidth),
        right: rect.right - parseFloat(style.borderRightWidth),
        top: rect.top + parseFloat(style.borderTopWidth),
        bottom: rect.bottom - parseFloat(style.borderBottomWidth),
      };
      const buttons = [...card.querySelectorAll('.bracket-roster__actions button')].map((button) => {
        const box = button.getBoundingClientRect();
        return {
          text: button.textContent?.trim() ?? '',
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          scrollWidth: button.scrollWidth,
          clientWidth: button.clientWidth,
          textOverflow: getComputedStyle(button).textOverflow,
        };
      });
      return {
        name: card.querySelector('.bracket-roster__name')?.textContent?.trim() ?? '',
        border,
        nameTop: card.querySelector('.bracket-roster__name')?.getBoundingClientRect().top ?? 0,
        buttons,
        scrollWidth: card.scrollWidth,
        clientWidth: card.clientWidth,
      };
    });
    return {
      cards,
      docScroll: document.documentElement.scrollWidth,
      docClient: document.documentElement.clientWidth,
    };
  });
}

function assertInside(cards: CardReport[]) {
  for (const card of cards) {
    expect(card.buttons.length, card.name).toBeGreaterThan(0);
    expect(card.scrollWidth, card.name).toBeLessThanOrEqual(card.clientWidth + 1);
    for (const button of card.buttons) {
      expect(button.left, `${card.name} ${button.text} left`).toBeGreaterThanOrEqual(card.border.left - 0.5);
      expect(button.right, `${card.name} ${button.text} right`).toBeLessThanOrEqual(card.border.right + 0.5);
      expect(button.top, `${card.name} ${button.text} top`).toBeGreaterThanOrEqual(card.border.top - 0.5);
      expect(button.bottom, `${card.name} ${button.text} bottom`).toBeLessThanOrEqual(card.border.bottom + 0.5);
      expect(button.textOverflow, button.text).not.toBe('ellipsis');
      expect(button.scrollWidth, `${button.text} clipped`).toBeLessThanOrEqual(button.clientWidth + 1);
      expect(button.text.endsWith('…') || button.text.endsWith('...'), button.text).toBe(false);
    }
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
    localStorage.setItem('matboard.bracketRoster.v1', JSON.stringify(roster));
  }, ROSTER);
});

for (const width of WIDTHS) {
  for (const weighIns of [false, true]) {
    test(`card buttons stay inside at ${width}px with weigh-ins ${weighIns ? 'on' : 'off'}`, async ({ page }) => {
      await openRoster(page, width, weighIns);
      const report = await cardReports(page);
      expect(report.docScroll).toBeLessThanOrEqual(report.docClient + 1);
      assertInside(report.cards);

      const labels = report.cards[0]?.buttons.map((button) => button.text) ?? [];
      expect(labels).toContain('Checked In');
      expect(labels).toContain('Ready');
      expect(labels).toContain('Edit');
      expect(labels).toContain('Remove');
      if (weighIns) expect(labels).toContain('✓ Made weight');
      else expect(labels.join(' ')).not.toContain('Made weight');

      if (width >= 1280) {
        for (const card of report.cards) {
          const tops = card.buttons.map((button) => button.top);
          expect(Math.max(...tops) - Math.min(...tops), card.name).toBeLessThan(1);
        }
        if (!weighIns) {
          for (const card of report.cards) {
            expect(Math.abs(card.buttons[0].top - card.nameTop), card.name).toBeLessThan(2);
          }
        }
      }

      if (width === 360 || width === 390) {
        const card = page.locator('[data-testid="bracket-roster-card"]').filter({ hasText: 'Mat Burns' });
        await card.getByRole('button', { name: 'Remove' }).click();
        await expect(card.getByRole('button', { name: 'Confirm remove' })).toBeVisible();
        const again = await cardReports(page);
        expect(again.docScroll).toBeLessThanOrEqual(again.docClient + 1);
        assertInside(again.cards);
        const confirm = again.cards.find((row) => row.name === 'Mat Burns')?.buttons.find((button) => button.text === 'Confirm remove');
        expect(confirm?.text).toBe('Confirm remove');
      }
    });
  }
}
