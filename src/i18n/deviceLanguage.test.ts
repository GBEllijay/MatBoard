import assert from 'node:assert/strict';
import test from 'node:test';
import { htmlLang } from './config.ts';
import { matchDeviceLanguage, resolveLanguage } from './deviceLanguage.ts';
import { siteLine } from './site.ts';
import { t } from './t.ts';
import i18n from './index.ts';

test('device languages map onto the catalogs we ship', () => {
  assert.equal(matchDeviceLanguage(['pt-BR']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['pt-PT', 'en-US']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['pt']), 'pt-BR');
  assert.equal(matchDeviceLanguage(['es-419']), 'es-419');
  assert.equal(matchDeviceLanguage(['es-MX']), 'es-419');
  assert.equal(matchDeviceLanguage(['es-ES']), 'es-ES');
  assert.equal(matchDeviceLanguage(['es-es']), 'es-ES');
  assert.equal(matchDeviceLanguage(['es']), 'es-419');
  assert.equal(matchDeviceLanguage(['es-AR']), 'es-419');
  assert.equal(matchDeviceLanguage(['ja-JP']), 'ja');
  assert.equal(matchDeviceLanguage(['ja']), 'ja');
  assert.equal(matchDeviceLanguage(['en-US', 'pt-BR']), 'en');
  assert.equal(matchDeviceLanguage(['fr-FR', 'de']), 'en');
  assert.equal(matchDeviceLanguage(['fr-FR', 'es-AR']), 'es-419');
  assert.equal(matchDeviceLanguage([]), 'en');
  assert.equal(htmlLang('es-ES'), 'es-ES');
  assert.equal(htmlLang('es-MX'), 'es-419');
  assert.equal(htmlLang('es'), 'es-419');
});

test('a saved choice wins over the device, and the query wins over both', () => {
  assert.equal(resolveLanguage({ query: null, stored: 'ja', languages: ['pt-BR'] }), 'ja');
  assert.equal(resolveLanguage({ query: 'en', stored: 'ja', languages: ['pt-BR'] }), 'en');
  assert.equal(resolveLanguage({ query: 'pseudo', stored: 'ja', languages: ['en-US'] }), 'pseudo');
  assert.equal(resolveLanguage({ query: 'es-MX', stored: 'en', languages: ['en-US'] }), 'es-419');
  assert.equal(resolveLanguage({ query: 'nope', stored: null, languages: ['ja-JP'] }), 'ja');
  assert.equal(resolveLanguage({ languages: ['en-GB'] }), 'en');
});

test('a filled catalog translates, and an empty string still falls back to English', async () => {
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(t('scoreboard:blue'), 'Azul');
    assert.equal(t('scoreboard:whiteSide'), 'Branco');
    assert.equal(t('scoreboard:colorName', { color: t('scoreboard:blue') }), 'Nome (Azul)');
    assert.equal(t('scoreboard:colorName', { color: t('scoreboard:whiteSide') }), 'Nome (Branco)');
    assert.equal(t('help:startAdvantage'), 'Start Advantage');
  } finally {
    await i18n.changeLanguage('en');
  }
  assert.equal(t('scoreboard:blue'), 'Blue');
});

test('es-ES uses a Spain string, then es-419, then English', async () => {
  i18n.addResource('es-419', 'scoreboard', 'blue', 'Azul');
  i18n.addResource('es-ES', 'scoreboard', 'blue', 'Azul peninsular');
  await i18n.changeLanguage('es-ES');
  try {
    assert.equal(t('scoreboard:blue'), 'Azul peninsular');
    i18n.addResource('es-ES', 'scoreboard', 'blue', '');
    assert.equal(t('scoreboard:blue'), 'Azul');
    i18n.addResource('es-419', 'scoreboard', 'blue', '');
    assert.equal(t('scoreboard:blue'), 'Blue');
    assert.equal(i18n.language, 'es-ES');
  } finally {
    i18n.addResource('es-ES', 'scoreboard', 'blue', '');
    i18n.addResource('es-419', 'scoreboard', 'blue', '');
    await i18n.changeLanguage('en');
  }
  assert.equal(t('scoreboard:blue'), 'Blue');
});

test('colorName uses the translated side name in every locale', async () => {
  const cases = [
    ['es-419', 'Nombre ({{color}})', 'Azul', 'Blanco', 'Nombre (Azul)', 'Nombre (Blanco)'],
    ['pt-BR', 'Nome ({{color}})', 'Azul', 'Branco', 'Nome (Azul)', 'Nome (Branco)'],
    ['ja', '{{color}}の選手名', '青', '白', '青の選手名', '白の選手名'],
  ] as const;
  try {
    for (const [lng, pattern, blue, white, blueName, whiteName] of cases) {
      i18n.addResource(lng, 'scoreboard', 'colorName', pattern);
      i18n.addResource(lng, 'scoreboard', 'blue', blue);
      i18n.addResource(lng, 'scoreboard', 'whiteSide', white);
      await i18n.changeLanguage(lng);
      assert.equal(t('scoreboard:colorName', { color: t('scoreboard:blue') }), blueName);
      assert.equal(t('scoreboard:colorName', { color: t('scoreboard:whiteSide') }), whiteName);
    }
  } finally {
    await i18n.changeLanguage('en');
  }
});

test('Japanese store badges keep a blank first line and the full phrase on the second', async () => {
  try {
    await i18n.changeLanguage('ja');
    assert.equal(siteLine('Download on the'), '');
    assert.equal(siteLine('Get it on'), '');
    assert.equal(siteLine('App Store'), 'App Storeからダウンロード');
    assert.equal(siteLine('Google Play'), 'Google Playで手に入れよう');
    assert.equal(t('scoreboard:openClassShort'), '無差別');
    await i18n.changeLanguage('pt-BR');
    assert.equal(siteLine('Download on the'), 'Baixar na');
    assert.equal(siteLine('App Store'), 'App Store');
  } finally {
    await i18n.changeLanguage('en');
  }
});
