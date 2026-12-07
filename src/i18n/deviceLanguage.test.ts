import assert from 'node:assert/strict';
import test from 'node:test';
import { matchDeviceLanguage, resolveLanguage } from './deviceLanguage.ts';
import { t } from './t.ts';
import i18n from './index.ts';

test('device languages map onto the catalogs we ship', () => {
  assert.equal(matchDeviceLanguage(['pt-BR']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['pt-PT', 'en-US']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['pt']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['es-419']), 'es-419');
  assert.equal(matchDeviceLanguage(['es-MX']), 'es-419');
  assert.equal(matchDeviceLanguage(['es-ES']), 'es-419');
  assert.equal(matchDeviceLanguage(['es']), 'es-419');
  assert.equal(matchDeviceLanguage(['ja-JP']), 'ja');
  assert.equal(matchDeviceLanguage(['ja']), 'ja');
  assert.equal(matchDeviceLanguage(['en-US', 'pt-BR']), 'en');
  assert.equal(matchDeviceLanguage(['fr-FR', 'de']), 'en');
  assert.equal(matchDeviceLanguage(['fr-FR', 'es-AR']), 'es-419');
  assert.equal(matchDeviceLanguage([]), 'en');
});

test('a saved choice wins over the device, and the query wins over both', () => {
  assert.equal(resolveLanguage({ query: null, stored: 'ja', languages: ['pt-BR'] }), 'ja');
  assert.equal(resolveLanguage({ query: 'en', stored: 'ja', languages: ['pt-BR'] }), 'en');
  assert.equal(resolveLanguage({ query: 'pseudo', stored: 'ja', languages: ['en-US'] }), 'pseudo');
  assert.equal(resolveLanguage({ query: 'es-MX', stored: 'en', languages: ['en-US'] }), 'es-419');
  assert.equal(resolveLanguage({ query: 'nope', stored: null, languages: ['ja-JP'] }), 'ja');
  assert.equal(resolveLanguage({ languages: ['en-GB'] }), 'en');
});

test('an empty catalog still renders the English string', async () => {
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(t('scoreboard:blue'), 'Blue');
    assert.equal(t('scoreboard:whiteSide'), 'White');
  } finally {
    await i18n.changeLanguage('en');
  }
  assert.equal(t('scoreboard:blue'), 'Blue');
});
