import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

/**
 * Owner Show QR picks the invite QR or the sign-in QR.
 * The phone page names the seat, refuses an expired code, and refuses a code already used.
 * Revoke tells the server so that seat's login sessions end.
 */

const SID = '5a1f3c2e-8b4d-4e6f-9a7b-1c2d3e4f5a6b';
const NONCE = '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b';
const b64 = (value: string) => Buffer.from(value).toString('base64url');
const INVITE = [
  b64(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: 'k1' })),
  b64(JSON.stringify({ typ: 'seat-invite', gym: 'b3c4d5e6-f7a8-4b9c-8d0e-1f2a3b4c5d6e', sid: SID, preset: 'instructors', nonce: NONCE, exp: 1900000000, v: 1 })),
  'x'.repeat(86),
].join('.');
const SHORT = `${Buffer.from(SID.replace(/-/g, ''), 'hex').toString('base64url')}${Buffer.from(NONCE.replace(/-/g, ''), 'hex').toString('base64url')}`;
const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE';
const EXPIRED = 'This sign-in QR has expired. Ask the gym owner for a new one.';
const USED = 'This sign-in QR was already used. Ask the gym owner for a new one.';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

function seedSeat() {
  return ({ sid, invite }: { sid: string; invite: string }) => {
    localStorage.setItem('advantage.proUnlocked', '1');
    localStorage.setItem('advantage.entitlement.token', 'owner-token');
    localStorage.setItem(
      'matboard.pro.instructorSeats.v1',
      JSON.stringify({
        version: 1,
        deviceGymId: 'device-fixture',
        seats: [
          {
            id: sid,
            gymId: 'device-fixture',
            email: 'augustus.coach@gmail.com',
            status: 'active',
            issuedAt: Date.now(),
            presetId: 'instructors',
            permissions: { galleryUpload: true, eventsAccess: true, proShopAccess: true },
            inviteToken: invite,
          },
        ],
      }),
    );
  };
}

test('a seat with no login still shows the invite QR', async ({ page, baseURL }) => {
  await page.addInitScript(seedSeat(), { sid: SID, invite: INVITE });
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' }));
  await page.route('**/api/seats/qr', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, reason: 'no-login', error: 'This seat has no sign-in yet. Use the invite QR.' }),
    }),
  );
  await page.goto('/instructors');
  await page.getByRole('button', { name: 'Show QR' }).click();
  const qr = page.locator('.seat-card .invite-link__qr');
  await expect(qr).toHaveAttribute('data-qr', 'invite');
  await qr.scrollIntoViewIfNeeded();
  const shot = PNG.sync.read(await qr.screenshot());
  const found = jsQR(new Uint8ClampedArray(shot.data), shot.width, shot.height);
  expect(found?.data).toBe(`${new URL(baseURL ?? page.url()).origin}/i/${SHORT}`);
  await expect(page.getByRole('button', { name: 'Copy invite link' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit permissions' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Revoke' })).toBeVisible();
});

test('a seat that has a login shows a sign-in QR the phone can read', async ({ page, baseURL }) => {
  await page.addInitScript(seedSeat(), { sid: SID, invite: INVITE });
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' }));
  await page.route('**/api/seats/qr', async (route) => {
    const body = route.request().postDataJSON() as { seatId?: string };
    expect(body.seatId).toBe(SID);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, token: TOKEN, name: 'Augustus', expiresAt: new Date(Date.now() + 120_000).toISOString() }),
    });
  });
  await page.goto('/instructors');
  const show = page.getByRole('button', { name: 'Show QR' });
  expect((await show.boundingBox())?.height).toBeGreaterThanOrEqual(64);
  await show.click();
  const qr = page.locator('.seat-card .invite-link__qr');
  await expect(qr).toHaveAttribute('data-qr', 'login');
  await expect(page.getByText('Sign-in QR for Augustus. It works for 2 minutes, one time.')).toBeVisible();
  await qr.scrollIntoViewIfNeeded();
  const shot = PNG.sync.read(await qr.screenshot());
  const found = jsQR(new Uint8ClampedArray(shot.data), shot.width, shot.height);
  expect(found?.data).toBe(`${new URL(baseURL ?? page.url()).origin}/q/${TOKEN}`);
});

test('the phone shows Sign in as the seat, then an expired or reused code stops', async ({ page }) => {
  await page.route('**/api/login/qr', async (route) => {
    const body = route.request().postDataJSON() as { confirm?: boolean; token?: string };
    expect(body.token).toBe(TOKEN);
    if (body.confirm === true) {
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, reason: 'used', error: USED }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, preview: true, name: 'Augustus' }),
    });
  });
  await page.goto(`/q/${TOKEN}`);
  const button = page.getByRole('button', { name: 'Sign in as Augustus' });
  await expect(button).toBeVisible();
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(64);
  await button.click();
  await expect(page.getByRole('alert')).toHaveText(USED);
  await expect(page.getByRole('button', { name: 'Sign in as Augustus' })).toHaveCount(0);

  await page.unroute('**/api/login/qr');
  await page.route('**/api/login/qr', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, reason: 'expired', error: EXPIRED }) }),
  );
  await page.goto(`/q/${TOKEN}`);
  await expect(page.getByRole('alert')).toHaveText(EXPIRED);
  await expect(page.getByRole('button', { name: /Sign in as/ })).toHaveCount(0);
});

test('a fresh sign-in QR signs the phone in', async ({ page }) => {
  await page.route('**/api/login/qr', async (route) => {
    const body = route.request().postDataJSON() as { confirm?: boolean };
    if (body.confirm === true) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          signedIn: true,
          email: 'au•••@gmail.com',
          sessionExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          profile: { email: 'au•••@gmail.com', editions: [], tier: 'seat', license: null, cloud: null, invites: [] },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, preview: true, name: 'Augustus' }),
    });
  });
  await page.goto(`/q/${TOKEN}`);
  await page.getByRole('button', { name: 'Sign in as Augustus' }).click();
  await expect(page).toHaveURL(/\/products$/);
});

test('Revoke tells the server and the binder leaves the open list', async ({ page }) => {
  await page.addInitScript(seedSeat(), { sid: SID, invite: INVITE });
  let sent: { token?: string; seatId?: string } | null = null;
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' }));
  await page.route('**/api/seats/revoke', async (route) => {
    sent = route.request().postDataJSON() as { token?: string; seatId?: string };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'revoked' }) });
  });
  await page.goto('/instructors');
  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByText('This signs them out.')).toBeVisible();
  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect.poll(() => sent?.seatId).toBe(SID);
  expect(sent?.token).toBe('owner-token');
  await expect(page.getByRole('heading', { name: 'Revoked' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show QR' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit permissions' })).toHaveCount(0);
});
