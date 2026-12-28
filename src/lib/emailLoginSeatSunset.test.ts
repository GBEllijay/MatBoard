import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Email sign-in and the legacy instructor-seat sunset (2026-12-28T00:00:00Z).
 * Sign-in used to save the seat with an unsigned `login:<seatId>` placeholder, which the
 * sunset then blocked, so Media Edition shut for email-signed-in instructors. Sign-in now
 * keeps the server-signed seat pass. An unsigned `login:<seatId>` stays blocked.
 */

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}
const local = memoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: memoryStorage(), configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: '' }, configurable: true });

const {
  ENTITLEMENT_DEVICE_KEY,
  clearEntitlementToken,
  entitlementSnapshot,
  setEntitlementClockForTests,
  setEntitlementConfigForTests,
  setEntitlementReadyForTests,
} = await import('./entitlement.ts');
const { LEGACY_AMNESTY_ENDS_AT } = await import('./legacyUnlock.ts');
const { applyLoginPayload } = await import('./emailLogin.ts');
const { homeTiles } = await import('./productTiles.ts');
const { isWhiteUnlocked } = await import('./whiteUnlock.ts');
const { isProUnlocked } = await import('./proUnlock.ts');
const { isCoachUnlocked, isCoachUnlimitedUnlocked } = await import('./coachUnlock.ts');
const { isMediaUnlocked } = await import('./mediaUnlock.ts');
const { isStudentEditionUnlocked } = await import('./studentUnlock.ts');
const { studentEditionEntitled } = await import('./studentEdition.ts');
const { rankSeatDoor } = await import('./ownerPassRank.ts');
const { proPlusCloudUnlocked } = await import('./proPlusCloud.ts');
const {
  INSTRUCTOR_SEATS_STORAGE_KEY,
  installAcceptedSeat,
  instructorInviteLink,
  isLiveSeat,
  isProgramDirectorSeat,
  readCurrentSeat,
  seatGrantsCoachMenus,
  seatGrantsMediaConsole,
} = await import('./instructorSeats.ts');
const { SEAT_SUNSET_ENDS_AT, isSignedSeatInvite, legacySeatBlocked, noteSeatSunset } = await import('./seatSunset.ts');
const { mediaEditionDoorOpen, visibleProHubs } = await import('./productNames.ts');
const { accountEditionsForDisplay } = await import('./accountEditions.ts');
const { handleLogin } = await import('../server/loginAccount.ts');
const { handleSeatIssue } = await import('../server/seats.ts');
const { recordPurchase } = await import('../server/purchaseRecords.ts');
const { sqliteD1 } = await import('../server/sqliteD1.ts');
const { issueToken } = await import('../server/tokenIssue.ts');

import type { LoginPayload } from './emailLogin.ts';
import type { PublicJwk } from './entitlementToken.ts';

const PEPPER = 'seat-sunset-pepper';
const ISSUED = new Date('2026-11-14T18:12:00.000Z');
/** After the sunset: Monday Dec 28, 2026, noon ET. */
const AFTER_SUNSET = Date.parse(SEAT_SUNSET_ENDS_AT) + 17 * 60 * 60 * 1000;
const ORIGIN = 'https://advantagebjjtimer.com';
const DEVICE = '6b1c43f1-7e0e-4bb2-9e0f-0a6b3e2b8c11';

async function keys() {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    secret: JSON.stringify(await crypto.subtle.exportKey('jwk', key.privateKey)),
    publicJwk: (await crypto.subtle.exportKey('jwk', key.publicKey)) as PublicJwk,
  };
}

function post(path: string, body: unknown) {
  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-advantage-app': '9.9.9', 'cf-connecting-ip': '198.51.100.21' },
    body: JSON.stringify(body),
  });
}

async function seatSignIn(preset: string, permissions?: Record<string, boolean>) {
  const db = sqliteD1();
  const pair = await keys();
  const env = { CODE_HASH_PEPPER: PEPPER, ENTITLEMENT_SIGNING_KEY: pair.secret, ENTITLEMENT_KEY_ID: 'k1', TURNSTILE_SECRET_KEY: 't' };
  const { licenseId } = await recordPurchase(db, {
    email: 'owner@gym.test',
    product: 'advantage-pro',
    source: 'code',
    sourceRef: 'code:alpha-1:salt:pro',
    sessionId: 'code:alpha-1:salt:pro',
    pepper: PEPPER,
    now: ISSUED,
  } as never);
  const ownerToken = await issueToken(pair.secret, {
    licenseId,
    grants: ['white', 'student', 'coach', 'pro', 'media'],
    tier: 'alpha',
    src: 'code',
    deviceId: 'owner-phone',
    now: ISSUED,
    kind: 'pro',
    subs: { state: 'active', cloud: true },
  } as never);
  const issued = await handleSeatIssue(
    post('/api/seats/issue', { token: ownerToken, email: 'marty@gym.test', preset, ...(permissions ? { permissions } : {}) }),
    env as never,
    db,
    () => ISSUED,
  );
  assert.equal(issued.status, 200);
  const seat = (await issued.json()) as { seatId: string; invite: string };
  const response = await handleLogin(
    post('/api/login/invite', { email: 'marty@gym.test', code: instructorInviteLink(seat.invite, ORIGIN), password: 'marty pass 12', deviceId: DEVICE }),
    env as never,
    db,
    () => ISSUED,
    async () => new Response('{}', { status: 404 }),
  );
  assert.equal(response.status, 200);
  return { pair, payload: (await response.json()) as LoginPayload, seat };
}

function resetBrowser(publicJwk: PublicJwk) {
  local.clear();
  clearEntitlementToken();
  setEntitlementClockForTests(() => AFTER_SUNSET);
  setEntitlementConfigForTests({ signing: true, keys: [{ kid: 'k1', jwk: publicJwk }], legacyAmnestyEndsAt: LEGACY_AMNESTY_ENDS_AT });
  setEntitlementReadyForTests(true);
  local.setItem(ENTITLEMENT_DEVICE_KEY, DEVICE);
  // Production loads this from /api/config.
  noteSeatSunset(SEAT_SUNSET_ENDS_AT);
}

function doorInput() {
  const seat = readCurrentSeat();
  return rankSeatDoor(
    {
      proUnlocked: isProUnlocked(),
      seat,
      seated: isLiveSeat(seat),
      seatGrantsMedia: seatGrantsMediaConsole(seat),
      programDirectorSeat: isProgramDirectorSeat(seat),
      coachMenus: seatGrantsCoachMenus(seat),
      mediaUnlocked: isMediaUnlocked(),
      coachUnlocked: isCoachUnlimitedUnlocked(),
    },
    entitlementSnapshot().claims,
  );
}

function productsTiles() {
  const door = doorInput();
  const owner = { pro: door.proUnlocked, coach: isCoachUnlocked(), white: isWhiteUnlocked(), student: isStudentEditionUnlocked() };
  const entitled = studentEditionEntitled(owner);
  return homeTiles({
    door,
    claims: entitlementSnapshot().claims,
    nowMs: AFTER_SUNSET,
    amnesty: entitlementSnapshot().amnesty,
    settled: true,
    whiteUnlocked: isWhiteUnlocked(),
    coachUnlocked: isCoachUnlocked(),
    studentOpen: entitled,
    studentDemo: !entitled,
    cloudOpen: proPlusCloudUnlocked(),
  });
}

function storedSeatToken(seatId: string): string | undefined {
  const raw = local.getItem(INSTRUCTOR_SEATS_STORAGE_KEY);
  if (!raw) return undefined;
  const archive = JSON.parse(raw) as { seats: { id: string; inviteToken: string }[] };
  return archive.seats.find((row) => row.id === seatId)?.inviteToken;
}

test('the server seat pass from email sign-in is a 3-part signed token', async () => {
  const { payload } = await seatSignIn('instructors');
  const token = payload.seat?.token ?? '';
  const parts = token.split('.');
  assert.equal(parts.length, 3);
  assert.ok(parts.every((part) => part.length > 10), parts.map((p) => p.length).join(','));
  assert.equal(isSignedSeatInvite(token), true);
});

test('after the sunset, email sign-in keeps the signed seat pass and Media Edition stays open', async () => {
  const { pair, payload, seat } = await seatSignIn('instructors');
  resetBrowser(pair.publicJwk);
  await applyLoginPayload(payload, local as unknown as Storage);
  assert.equal(storedSeatToken(seat.seatId), payload.seat?.token);
  const live = readCurrentSeat();
  assert.ok(live, 'readCurrentSeat returns the live seat after the sunset');
  assert.equal(live?.id, seat.seatId);
  assert.equal(seatGrantsMediaConsole(live), true);
  assert.equal(mediaEditionDoorOpen(doorInput()), true, '/media and the Media card stay open');
  assert.equal(productsTiles().media, 'open');
  assert.ok(visibleProHubs(doorInput()).length > 0, 'Pro hubs stay visible');
});

test('after the sunset, an unsigned login:<seatId> seat is still blocked', async () => {
  const { pair, payload, seat } = await seatSignIn('instructors');
  resetBrowser(pair.publicJwk);
  await applyLoginPayload(payload, local as unknown as Storage);
  // Rewrite the stored seat the way the old sign-in did.
  installAcceptedSeat({
    id: seat.seatId,
    email: 'marty@gym.test',
    presetId: 'instructors',
    inviteToken: `login:${seat.seatId}`,
    permissions: payload.seat?.permissions,
  });
  assert.equal(legacySeatBlocked(`login:${seat.seatId}`, AFTER_SUNSET), true);
  assert.equal(readCurrentSeat(), null, 'a faked unsigned seat does not become live');
  assert.equal(mediaEditionDoorOpen(doorInput()), false);
});

test('a browser that still has the old login:<seatId> seat is upgraded by the next sign-in or Account refresh', async () => {
  const { pair, payload, seat } = await seatSignIn('instructors');
  resetBrowser(pair.publicJwk);
  installAcceptedSeat({
    id: seat.seatId,
    email: 'marty@gym.test',
    presetId: 'instructors',
    inviteToken: `login:${seat.seatId}`,
    permissions: payload.seat?.permissions,
  });
  assert.equal(readCurrentSeat(), null);
  // /account calls fetchAccount(true), which runs applyLoginPayload with the session's payload.
  await applyLoginPayload(payload, local as unknown as Storage);
  assert.equal(storedSeatToken(seat.seatId), payload.seat?.token);
  assert.equal(readCurrentSeat()?.id, seat.seatId);
  assert.equal(mediaEditionDoorOpen(doorInput()), true);
});

test('an unsigned seat token from a broken answer is not stored as signed', async () => {
  const { pair, payload, seat } = await seatSignIn('instructors');
  resetBrowser(pair.publicJwk);
  await applyLoginPayload({ ...payload, seat: { ...payload.seat!, token: 'not-signed' } }, local as unknown as Storage);
  assert.equal(storedSeatToken(seat.seatId), `login:${seat.seatId}`);
  assert.equal(readCurrentSeat(), null);
});

test('Account "Your editions" lists Media Edition only when the seat switches open it', async () => {
  const withMedia = await seatSignIn('instructors');
  assert.ok(accountEditionsForDisplay(withMedia.payload).includes('media'), JSON.stringify(withMedia.payload.seat));
  const galleryOnly = await seatSignIn('coach', { galleryUpload: true });
  assert.ok(accountEditionsForDisplay(galleryOnly.payload).includes('media'));
  const coach = await seatSignIn('coach');
  assert.equal(accountEditionsForDisplay(coach.payload).includes('media'), false, JSON.stringify(coach.payload.seat));
  const assistant = await seatSignIn('assistant-coach');
  assert.equal(accountEditionsForDisplay(assistant.payload).includes('media'), false);
  const turnedOff = await seatSignIn('instructors', { galleryUpload: false, eventsAccess: false, proShopAccess: false });
  assert.equal(accountEditionsForDisplay(turnedOff.payload).includes('media'), false, JSON.stringify(turnedOff.payload.seat));
  // No seat: nothing added.
  const { seat: _seat, ...noSeat } = coach.payload;
  assert.equal(accountEditionsForDisplay(noSeat as LoginPayload).includes('media'), false);
});
