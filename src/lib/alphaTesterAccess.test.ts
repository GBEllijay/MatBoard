import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  clearEntitlementToken,
  setEntitlementConfigForTests,
  setEntitlementReadyForTests,
} from './entitlement.ts';
import { hasAlphaTesterAccess } from './alphaTesterAccess.ts';
import { acceptInstructorInvite, issueInstructorInvite, signOutInstructorSeat } from './instructorSeats.ts';
import { clearOwnerTestGrant } from './ownerTestGrant.ts';
import { STUDENT_CODE_KEY } from './studentDriveCopy.ts';
import { setStudentEditionUnlocked } from './studentUnlock.ts';
import { setWhiteUnlocked } from './whiteUnlock.ts';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: memoryStorage(), configurable: true });

function reset(): void {
  localStorage.clear();
  sessionStorage.clear();
  clearEntitlementToken();
  clearOwnerTestGrant();
  signOutInstructorSeat();
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({
    signing: false,
    keys: [],
    legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z',
  });
}

test('a visitor with nothing saved is not an alpha tester', () => {
  reset();
  assert.equal(hasAlphaTesterAccess(), false);
});

test('a Scoreboard (White) purchase alone is not alpha access', () => {
  reset();
  setWhiteUnlocked(true);
  assert.equal(hasAlphaTesterAccess(), false);
});

test('a Student unlock, a saved student code, or a live instructor seat is alpha access', () => {
  reset();
  setStudentEditionUnlocked(true);
  assert.equal(hasAlphaTesterAccess(), true);

  reset();
  localStorage.setItem(STUDENT_CODE_KEY, 'STU-14');
  assert.equal(hasAlphaTesterAccess(), true);

  reset();
  const issued = issueInstructorInvite({
    email: 'coach@gym.test',
    origin: 'http://localhost',
    token: 'tok-alpha-seat',
    id: 'seat-alpha-1',
  });
  assert.equal(issued.ok, true);
  assert.equal(acceptInstructorInvite('tok-alpha-seat').ok, true);
  assert.equal(hasAlphaTesterAccess(), true);
});

test('/terms, /privacy and /faq send noindex headers and are not blocked in robots.txt or listed in a sitemap', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  for (const path of ['/terms', '/terms/', '/privacy', '/privacy/', '/faq', '/faq/']) {
    const block = new RegExp(`^${path}\\n  X-Robots-Tag: noindex, nofollow$`, 'm');
    assert.match(headers, block, path);
  }
  for (const file of ['robots.txt', 'sitemap.xml']) {
    let text = '';
    try {
      text = readFileSync(new URL(`../../public/${file}`, import.meta.url), 'utf8');
    } catch {
      continue;
    }
    assert.doesNotMatch(text, /\/(terms|privacy|faq)\b/, file);
  }
});
