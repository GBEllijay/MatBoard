import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { accountEditionDoors } from './accountEditions.ts';
import type { LoginPayload } from './emailLogin.ts';

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function payload(input: {
  editions?: string[];
  license?: LoginPayload['profile']['license'];
  invites?: LoginPayload['profile']['invites'];
  seat?: LoginPayload['seat'];
}): LoginPayload {
  return {
    ok: true,
    signedIn: true,
    email: 'a***@gmail.com',
    sessionExpiresAt: '2099-01-01T00:00:00.000Z',
    profile: {
      email: 'a***@gmail.com',
      editions: input.editions ?? [],
      tier: input.seat ? 'seat' : null,
      license: input.license === undefined ? null : input.license,
      cloud: null,
      invites: input.invites ?? [],
    },
    ...(input.seat ? { seat: input.seat } : {}),
  };
}

const seat = {
  token: 'seat-token',
  seatId: 'seat-1',
  gymId: 'd134aa49',
  preset: 'instructors',
  email: 'advantageappllc@gmail.com',
  permissions: {},
  editions: ['white', 'student', 'coach', 'pro'],
};

test('a seat with no license of its own lists the seat editions, not an empty owner list', () => {
  assert.deepEqual(accountEditionDoors(payload({ seat })), ['white', 'student', 'coach', 'pro']);
  assert.deepEqual(
    accountEditionDoors(payload({
      seat: { ...seat, editions: undefined },
      invites: [{
        kind: 'seat',
        gym: 'd134aa49',
        gymName: 'Gym',
        issuer: 'Gym owner',
        preset: 'instructors',
        editions: ['white', 'student', 'coach', 'pro'],
        features: {},
        redeemedAt: null,
        active: true,
      }],
    })),
    ['white', 'student', 'coach', 'pro'],
  );
});

test('an email that owns a license keeps that license list, and unknown seat doors are dropped', () => {
  const license = { grants: [], ownerAcademy: false, accountId: null };
  assert.deepEqual(accountEditionDoors(payload({ editions: ['white'], license, seat })), ['white']);
  assert.deepEqual(
    accountEditionDoors(payload({ seat: { ...seat, editions: ['white', 'white', 'nope', 'media'] } })),
    ['white', 'media'],
  );
  assert.deepEqual(accountEditionDoors(payload({})), []);
});

test('alpha Home and Back marks on the inside pages use the alpha home path, and the public storefront does not', () => {
  for (const file of [
    '../pages/Home.tsx',
    '../pages/Account.tsx',
    '../pages/LoginQr.tsx',
    '../pages/BuyEdition.tsx',
    '../pages/MediaEdition.tsx',
    '../pages/ProLocked.tsx',
    '../pages/Faq.tsx',
    '../components/LegalPage.tsx',
  ]) {
    const page = source(file);
    assert.match(page, /useAlphaHomePath\(\)/, file);
    assert.doesNotMatch(page, /<HomeMark to="\/"/, file);
    assert.doesNotMatch(page, /<HistoryBackMark fallback="\/"/, file);
  }
  const home = source('../pages/Home.tsx');
  assert.match(home, /<HistoryBackMark fallback=\{homeTo\} \/>/);
  assert.match(home, /<HomeMark to=\{homeTo\}/);
  const legal = source('../components/LegalPage.tsx');
  assert.match(legal, /<Link className="btn btn--ghost" to=\{homeTo\}>/);
  const account = source('../pages/Account.tsx');
  assert.match(account, /accountEditionsForDisplay\(payload\)/);
  assert.match(account, /All editions/);
  assert.match(account, /to=\{PRODUCTS_PATH\}>All editions/);

  const store = source('../pages/Storefront.tsx');
  const hero = source('../pages/StorefrontHero.tsx');
  assert.match(store, /<AlphaTesterLink \/>/);
  assert.doesNotMatch(store, /useAlphaHomePath|PRODUCTS_PATH|Open my apps/);
  assert.doesNotMatch(hero, /PRODUCTS_PATH|Open my apps|useAlphaHomePath/);

  const ios = source('../ios/WhiteHome.tsx');
  assert.match(ios, /<HomeMark to="\/white" \/>/);
  assert.doesNotMatch(ios, /useAlphaHomePath/);
  assert.doesNotMatch(source('../ios/IosBuyPage.tsx'), /useAlphaHomePath/);
});
