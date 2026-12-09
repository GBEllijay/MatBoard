import { expect, test } from '@playwright/test';

test('a scoreboard call scores once and can be undone from the controller', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('matboard.tvTip.v1', '1');
    const wins = window as Window & {
      SpeechRecognition?: new () => MockRecognition;
      webkitSpeechRecognition?: new () => MockRecognition;
      __rec?: MockRecognition;
    };
    class MockRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      onaudiostart: (() => void) | null = null;
      onstart: (() => void) | null = null;
      start(): void {
        wins.__rec = this;
        this.onstart?.();
        this.onaudiostart?.();
      }
      stop(): void {
        this.onend?.();
      }
    }
    wins.SpeechRecognition = MockRecognition;
    wins.webkitSpeechRecognition = MockRecognition;
  });

  await page.goto('/match/control?from=white', { waitUntil: 'domcontentloaded' });
  const voice = page.getByRole('checkbox', { name: 'Voice commands' });
  await expect(voice).toBeVisible();
  await expect(page.getByText('Tap the checkbox once.')).toBeVisible();
  await voice.check();
  await expect(voice).toBeChecked();

  const say = (transcript: string, confidence = 0.92) =>
    page.evaluate(
      ({ transcript, confidence }) => {
        const rec = (window as Window & { __rec?: { onresult: ((event: unknown) => void) | null } }).__rec;
        rec?.onresult?.({
          resultIndex: 0,
          results: [{ isFinal: true, 0: { transcript, confidence } }],
        });
      },
      { transcript, confidence },
    );

  const bluePoints = page.locator('.pad--blue .fat-score--points');
  await say('blue three');
  await expect(page.locator('[data-scoreboard-voice]')).toHaveText('BLUE +3');
  await expect(bluePoints).toHaveAttribute('aria-label', /Points: 3\b/);
  await expect(page.getByText('Heard: blue three. Accepted')).toBeVisible();

  await say('blue three');
  await expect(bluePoints).toHaveAttribute('aria-label', /Points: 3\b/);

  await say('go blue');
  await say('blue two white two');
  await expect(bluePoints).toHaveAttribute('aria-label', /Points: 3\b/);

  await say('scratch that');
  await expect(page.locator('[data-scoreboard-voice]')).toHaveText('UNDONE');
  await expect(bluePoints).toHaveAttribute('aria-label', /Points: 0\b/);

  await say('time or start');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByText('Heard: time or start. Accepted')).toBeVisible();
  await say('not a real call');
  await expect(page.getByText('Heard: not a real call. Ignored: not a command')).toBeVisible();
  await expect(page.locator('main.display')).toHaveCount(0);
});
