import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { resolveEnglish } from '../i18n/resolveEnglish.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

/** Text of each `IOS_WHITE_BUNDLE ? … :` true branch. The website alternative is left out. */
function iosTrueBranches(source: string): string {
  const parts: string[] = [];
  const mark = 'IOS_WHITE_BUNDLE';
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf(mark, from);
    if (at < 0) break;
    let i = at + mark.length;
    while (i < source.length && /\s/.test(source[i])) i += 1;
    if (source[i] !== '?') {
      from = at + mark.length;
      continue;
    }
    i += 1;
    while (i < source.length && /\s/.test(source[i])) i += 1;
    const end = ternaryElse(source, i);
    parts.push(source.slice(i, end));
    from = end;
  }
  return parts.join('\n');
}

function ternaryElse(source: string, start: number): number {
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') depth += 1;
    else if (ch === ')' || ch === '}' || ch === ']') depth -= 1;
    else if (ch === ':' && depth === 0) return i;
  }
  return source.length;
}

test('iOS Display copy does not send the scoreboard to a second iPhone, iPad, or another device', () => {
  const home = resolveEnglish(read('src/ios/WhiteHome.tsx'));
  const cast = read('src/ios/whiteCopy.ts');
  const buy = resolveEnglish(read('src/ios/IosBuyPage.tsx'));
  const live = resolveEnglish(iosTrueBranches(read('src/components/LiveBoutCard.tsx')));
  const rounds = resolveEnglish(iosTrueBranches(read('src/components/RoundsCard.tsx')));
  const controller = resolveEnglish(iosTrueBranches(read('src/pages/MatchController.tsx')));
  const shown = [home, cast, buy, live, rounds, controller].join('\n');

  assert.doesNotMatch(shown, /second iPhone/i);
  assert.doesNotMatch(shown, /second iPad/i);
  assert.doesNotMatch(shown, /another device/i);
  assert.doesNotMatch(shown, /another iPhone/i);
  assert.doesNotMatch(shown, /open Display on a/i);
  assert.doesNotMatch(shown, /\bbrowser\b/i);
  assert.doesNotMatch(shown, /Chromecast/);
  assert.doesNotMatch(shown, /computer plugged/i);
  assert.match(shown, /Show the Display on your TV with AirPlay screen mirroring\./);
  assert.match(live, /Show the Display on your TV with AirPlay screen mirroring\./);
  assert.match(rounds, /Show it on your TV with AirPlay screen mirroring\./);
  assert.doesNotMatch(rounds, /second iPhone/);

  const website = resolveEnglish(read('src/pages/White.tsx'));
  const websiteCard = resolveEnglish(read('src/components/LiveBoutCard.tsx'));
  assert.match(website, /open Display on a second/);
  assert.match(website, /open this site on a computer/);
  assert.match(websiteCard, /computer plugged into the TV/);
});

test('the iOS gym TV help sheet is three sections and the website sheet stays', () => {
  const source = read('src/pages/MatchController.tsx');
  const helpAt = source.indexOf('howToShowTheScoreboardOnAGym');
  const helpEnd = source.indexOf('</Sheet>', helpAt);
  assert.ok(helpAt > 0 && helpEnd > helpAt);
  const raw = source.slice(helpAt, helpEnd);
  const help = resolveEnglish(raw);
  const ios = resolveEnglish(iosTrueBranches(raw));

  assert.match(ios, /Turn on AirPlay screen mirroring to your TV, then open Display\./);
  assert.match(ios, /Use <strong>Controller<\/strong> on this iPhone or iPad to run the clock and scores\./);
  assert.match(ios, /Run the bout on this iPhone or iPad while the TV shows the Display\./);
  assert.doesNotMatch(ios, /Show the Display on your TV with AirPlay screen mirroring/);
  assert.doesNotMatch(ios, /['"]AirPlay['"]/);
  assert.doesNotMatch(ios, /browser|website|second iPhone|second iPad/i);
  assert.equal(ios.match(/<h3>/g), null);

  assert.match(help, /Plug a computer or stick into the TV \(or use the TV’s browser if it has one\)/);
  assert.match(help, /Open Advantage and use <strong>Controller<\/strong> \(or Match\) to run the clock and scores/);
  assert.match(help, /<h3>Casting<\/h3>/);
  assert.match(help, /You can also cast from your phone to the TV with AirPlay or Chromecast when your TV supports it/);
  assert.match(help, /open Display on the TV-side browser and fullscreen there for the clearest board/);
  assert.match(help, /Use one phone as Controller and one screen as Display\. That’s the setup that works best on the mat\./);
  assert.doesNotMatch(help, /<h3>AirPlay<\/h3>|IOS_WHITE_BUNDLE \? 'AirPlay'/);
});

test('the iOS Rounds card uses the owner wording and leaves the skins tagline off that card', () => {
  const iosCopy =
    'Round timer for the gym TV. Show it on your TV with AirPlay screen mirroring. Set round length, rest time and number of rounds. Siri voice activation enabled. Includes custom background skins with option to upload your own background or logo.';
  const webCopy =
    'Round timer for the gym TV. Open it on a computer plugged into the TV, or cast from your phone. Set round length, rest time, and how many rounds.';
  const card = read('src/components/RoundsCard.tsx');
  const rounds = resolveEnglish(iosTrueBranches(card));

  assert.match(rounds, /Show it on your TV with AirPlay screen mirroring\. Set round length, rest time and number of rounds\. Siri voice activation enabled\. Includes custom background skins with option to upload your own background or logo\./);
  assert.doesNotMatch(rounds, /Customizable with logo and skins/);
  assert.doesNotMatch(rounds, /how many rounds/);
  assert.match(
    card,
    /IOS_WHITE_BUNDLE \? null : \(\s*<span className="rounds-card__tagline">\{t\('timer:customizableWithLogoAndSkins'\)\}<\/span>/,
  );

  const en = JSON.parse(read('src/locales/en/timer.json')) as Record<string, string>;
  const ios = JSON.parse(read('src/locales/ios-en/timer.json')) as Record<string, string>;
  assert.equal(en.roundTimerForTheGymTvShowIt, iosCopy);
  assert.equal(ios.roundTimerForTheGymTvShowIt, iosCopy);
  assert.equal(en.roundTimerForTheGymTvOpenIt, webCopy);
  assert.equal(ios.roundTimerForTheGymTvOpenIt, webCopy);
  assert.doesNotMatch(en.roundTimerForTheGymTvOpenIt, /Siri/);
  assert.equal(en.customizableWithLogoAndSkins, 'Customizable with logo and skins');

  const actionsAt = card.indexOf('className="mode-card__actions"');
  assert.ok(actionsAt > 0);
  assert.doesNotMatch(card.slice(actionsAt), /IOS_WHITE_BUNDLE/);
  assert.match(card, /className="mode-card__hit"/);
  assert.match(card, /to=\{ROUNDS_PATH\}/);
  assert.match(card, /to=\{CONTROLLER_PATH\}/);
  assert.match(card, /data-rounds-skins="true"/);
  assert.match(card, /t\('timer:rounds'\)/);
  assert.match(card, /t\('timer:controller'\)/);

  const translated = {
    'es-419':
      'Temporizador de rounds para la TV de la academia. Muéstralo en tu TV con duplicación de pantalla de AirPlay. Configura la duración del round, el tiempo de descanso y el número de rounds. Activación por voz de Siri habilitada. Incluye temas de fondo personalizados con la opción de subir tu propio fondo o logo.',
    'pt-BR':
      'Cronômetro de rounds para a TV da academia. Mostre na TV com o espelhamento de tela do AirPlay. Defina a duração do round, o tempo de descanso e o número de rounds. Ativação por voz da Siri habilitada. Inclui temas de fundo personalizados com a opção de enviar seu próprio fundo ou logo.',
    ja: '道場のテレビ用ラウンドタイマー。AirPlayの画面ミラーリングでテレビに表示できます。ラウンド時間、休憩時間、ラウンド数を設定できます。Siriの音声起動が有効です。カスタム背景スキンが含まれ、自分の背景やロゴをアップロードできます。',
  };
  for (const [locale, expected] of Object.entries(translated)) {
    for (const prefix of ['', 'ios-']) {
      const bag = JSON.parse(read(`src/locales/${prefix}${locale}/timer.json`)) as Record<string, string>;
      assert.equal(bag.roundTimerForTheGymTvShowIt, expected, `${prefix}${locale}`);
      assert.match(bag.roundTimerForTheGymTvShowIt, /Siri/);
      assert.doesNotMatch(bag.roundTimerForTheGymTvOpenIt, /Siri/);
    }
  }
});
