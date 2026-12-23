/**
 * Build the Advantage Android web bundle.
 *
 * 1. Build the Android Advantage bundle (VITE_APP_TARGET=android-white) straight into
 *    dist-android, so dist-ios and ios/ are never touched. android-white is the iPhone
 *    store app plus the website voice-activation switch, parser and web voice copy.
 * 2. Finish it the same way the iPhone bundle is finished (edition files and rules dropped).
 * 3. Swap Apple-only wording for Android wording (AirPlay, App Store, iPhone/iPad, Apple ID...),
 *    point Manage subscriptions at Google Play, and drop the Siri-only FAQ phrases.
 * 4. Add Android safe-area overrides (no forced iPhone 50px top / 44px side padding) and hide
 *    the Siri-only buttons and lines.
 * 5. Check the result for leftover Apple wording and forbidden public terms.
 * 6. Copy dist-android into android/app/src/main/assets/public.
 */
import { spawnSync } from 'node:child_process';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'dist-android');
const assets = path.join(root, 'android/app/src/main/assets/public');

function run(cmd, args, env = {}) {
  const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) {
    console.error(cmd + ' ' + args.join(' ') + ' failed');
    process.exit(result.status ?? 1);
  }
}

async function walk(dir, visit) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, visit);
    else await visit(full);
  }
}

// 1 + 2. Build.
await rm(out, { recursive: true, force: true });
run('npx', ['tsc', '-b'], { VITE_APP_TARGET: 'android-white' });
run('npx', ['vite', 'build', '--outDir', 'dist-android'], { VITE_APP_TARGET: 'android-white' });
run('node', ['scripts/ios/finish-ios-bundle.mjs', 'dist-android'], { ADVANTAGE_ANDROID_VOICE_BUNDLE: '1' });

// 3. Wording. Longest, most specific phrases first.
const swaps = [
  // --- Siri-only sentences inside longer lines: drop them ---
  [' Siri voice activation enabled.', ''],
  [' Activación por voz de Siri habilitada.', ''],
  [' Ativação por voz da Siri habilitada.', ''],
  ['Siriの音声起動が有効です。', ''],
  [' Siri controls the timers: the round timer (Start, Pause, Resume, Reset, Stop, Next round, and Skip rest) and the scoreboard match clock (start, pause, resume, stop, reset, and add or remove one, five, or ten seconds). Siri never scores points, advantages, or penalties. The Siri phrases for both timers are in the FAQ. They register after the app is opened once following install or an update.', ''],
  ['How do I skip rest, and what can I say to Siri?', 'How do I skip rest?'],

  // --- Legal pages written for the App Store (English only) ---
  ['Apple’s Standard End User License Agreement, available at https://www.apple.com/legal/internet-services/itunes/dev/stdeula/, also applies to your download and use of the App. If these Terms and Apple’s Standard EULA conflict on the license to use the App on your Apple-branded devices, Apple’s Standard EULA controls. These Terms control the other subjects they cover, including purchases, subscriptions, acceptable use, and our contact information.', 'The Google Play Terms of Service also apply to your download and use of the App.'],
  ['as permitted by Apple’s Standard EULA and any other applicable Apple terms', 'as permitted by these Terms and any other applicable Google Play terms'],
  ['Apple-branded devices', 'Android devices'],
  ['Apple App Store iPhone and iPad app', 'Google Play Android phone and tablet app'],
  ['the iPhone and iPad application offered on the Apple App Store', 'the Android phone and tablet application offered on Google Play'],
  ['Apple App Store', 'Google Play'],
  ['The App is rated 4+ on the App Store.', 'The App is offered on Google Play.'],
  ['rated 4+ on the App Store', 'offered on Google Play'],
  ['The App is rated 4+.', 'The App is offered on Google Play.'],
  ['13. What is the App Store age rating?', '13. What ages is the App for?'],
  ['https://apps.apple.com/account/subscriptions', 'https://play.google.com/store/account/subscriptions'],
  ['On an iPhone or iPad, this is typically Settings, your name, Subscriptions. You may also use Apple’s subscription-management page at', 'In the Google Play Store app, tap your profile picture, then Payments & subscriptions, then Subscriptions. You may also use'],
  ['open Settings on your iPhone or iPad, tap your name, then tap Subscriptions, or visit', 'open the Google Play Store app, tap your profile picture, then Payments & subscriptions, then Subscriptions, or visit'],
  ['open Settings on your iPhone or iPad, tap your name, then tap Subscriptions, or use', 'open the Google Play Store app, tap your profile picture, then Payments & subscriptions, then Subscriptions, or use'],
  ['Open Settings on your iPhone or iPad, tap your name, then tap Subscriptions.', 'Open the Google Play Store app, tap your profile picture, then Payments & subscriptions, then Subscriptions.'],
  ['Cancel it in Settings as described above', 'Cancel it in Google Play as described above'],
  ['https://reportaproblem.apple.com or through Apple Support at https://support.apple.com', 'https://support.google.com/googleplay/answer/2479637'],
  ['https://reportaproblem.apple.com', 'https://support.google.com/googleplay/answer/2479637'],
  ['(https://support.apple.com)', '(https://support.google.com/googleplay)'],
  ['Apple decides refund requests under its policies. If Apple grants a refund, Apple may charge that amount back to us under the Apple Developer Program agreements.', 'Google decides refund requests under its policies.'],
  ['Apple decides the request under its policies.', 'Google decides the request under its policies.'],
  ['Apple’s then-current price-change rules', 'Google Play’s then-current price-change rules'],
  ['Apple’s chargebacks or refunds are governed by Apple’s agreements with us and with you', 'Google Play’s chargebacks or refunds are governed by Google’s agreements with us and with you'],
  ['except as Apple may refund under its own refund rules', 'except as Google Play may refund under its own refund rules'],
  ['Redemption through the App Store.', 'Redemption through Google Play.'],
  ['using a redemption link or your App Store account, and Apple handles the transaction. Redemption is subject to Apple’s terms for offer codes, including any limits Apple sets', 'and Google handles the transaction. Redemption is subject to Google Play’s terms for promo codes, including any limits Google sets'],
  ['Apple’s Standard EULA or the Apple Developer Program License Agreement, Apple and its subsidiaries are third-party beneficiaries of the end-user license for the App and may enforce it against you.', 'Google Play’s terms, Google may have rights under those terms.'],
  ['Apple does not acquire ownership of the App from you or from us by distributing it. Apple, the Apple logo, App Store, Apple ID, Family Sharing, iPhone, and iPad are trademarks of Apple Inc.', 'Google Play and Google are trademarks of Google LLC.'],
  ['The App is offered by Advantage App, LLC, not by Apple.', 'The App is offered by Advantage App, LLC, not by Google.'],
  ['Advantage App, LLC, not Apple, provides maintenance', 'Advantage App, LLC, not Google, provides maintenance'],
  ['Apple is not responsible for the App or its content.', 'Google is not responsible for the App or its content.'],
  ['together with the Privacy Policy and any Apple terms that apply', 'together with the Privacy Policy and any Google Play terms that apply'],
  ['The App uses Apple’s StoreKit to load the prices Apple shows in your App Store currency, complete a purchase, listen for Apple’s transaction updates, and check which purchases are currently entitled to the Apple ID signed in on the device.', 'The App uses Google Play Billing to load the prices Google Play shows in your local currency, complete a purchase, and check which purchases are currently entitled to the Google account signed in on the device.'],
  ['The App does not use location, contacts, or the microphone.', 'If you turn on voice commands on the round timer or the scoreboard, Android asks for microphone access. Voice commands are off until you turn them on. Speech is recognized by your device’s speech recognition service, which may send it to its provider to recognize it. Advantage never records or stores audio. The App does not use location or contacts.'],
  ['That on-device storage uses iOS data protection.', 'That on-device storage is kept in the app’s private storage on Android.'],
  ['the iOS Keychain', 'the app’s private storage'],
  ['through the iOS Files interface, the share sheet, or AirDrop', 'through the Android file picker or the share sheet'],
  ['to the Files app or AirDrop it', 'with the Android file picker or share sheet'],
  ['If you use Screen Mirroring, AirPlay, or an HDMI adapter', 'If you use Cast, screen mirroring, or an HDMI adapter'],
  ['iOS asks for camera access', 'Android asks for camera access'],
  ['iOS asks for notification permission', 'Android asks for notification permission'],
  [' Siri, Shortcuts, Spotlight, and the Action button can start, pause, resume, reset, or skip rounds; Apple handles your speech under Apple’s privacy terms, and the App receives only the command.', ''],
  ['sales and subscription reports, which are handled by Apple’s systems', 'sales and subscription reports, which are handled by Google’s systems'],
  ['Purchase records are kept by Apple under Apple’s policies.', 'Purchase records are kept by Google under Google’s policies.'],
  ['Restore Purchases asks Apple to sync purchases for that Apple ID and then unlocks the App if Apple reports', 'Restore Purchases asks Google Play for the purchases on that Google account and then unlocks the App if Google Play reports'],
  ['Apple syncs purchases for the Apple ID signed in on the device.', 'Google Play checks the purchases for the Google account signed in on the device.'],
  ['The App requires an iPhone running iOS 17 or later, or an iPad running iPadOS 17 or later.', 'The App runs on Android phones and tablets.'],
  ['Swipe down from the top-right corner, tap Focus, then Do Not Disturb.', 'Swipe down from the top of the screen and turn on Do Not Disturb.'],
  ['Family Sharing is not enabled for this App.', ''],
  ['and are not shared with a Family Sharing group.', '.'],
  ['No. Family Sharing is off. Neither purchase is shared with a Family Sharing group. ', 'No. '],
  ['Family Sharing is off, so purchases are for the Apple ID that bought them.', 'Purchases are for the Google account that bought them.'],
  ['12. Can I share the app with my family?', '12. Can I share my purchase with my family?'],

  // --- Account wording ---
  ['Apple ID settings', 'Google Play subscriptions'],
  ['Apple ID subscriptions', 'Google Play subscriptions'],
  ['Apple ID', 'Google account'],
  ['ID Apple', 'conta do Google'],
  ['Waiting for Apple…', 'Waiting for Google Play…'],
  ['Esperando a Apple…', 'Esperando a Google Play…'],
  ['Aguardando a Apple…', 'Aguardando o Google Play…'],
  ['Appleに応答を待っています…', 'Google Playの応答を待っています…'],
  ['Still checking with Apple…', 'Still checking with Google Play…'],
  ['Todavía consultando con Apple…', 'Todavía consultando con Google Play…'],
  ['Seguimos consultando con Apple…', 'Seguimos consultando con Google Play…'],
  ['Ainda verificando com a Apple…', 'Ainda verificando com o Google Play…'],
  ['Appleに確認中です…', 'Google Playに確認中です…'],
  ["Couldn't reach Apple.", "Couldn't reach Google Play."],
  ['No se pudo conectar con Apple.', 'No se pudo conectar con Google Play.'],
  ['No se ha podido conectar con Apple.', 'No se ha podido conectar con Google Play.'],
  ['Não foi possível conectar à Apple.', 'Não foi possível conectar ao Google Play.'],
  ['Appleに接続できませんでした。', 'Google Playに接続できませんでした。'],

  // --- Store wording ---
  ['App Store legal pages', 'Google Play legal pages'],
  ['Páginas legales de App Store', 'Páginas legales de Google Play'],
  ['Páginas legais da App Store', 'Páginas legais do Google Play'],
  ['App Storeの規約ページ', 'Google Playの規約ページ'],
  ['listed on the App Store as', 'listed on Google Play as'],
  ['que aparece en el App Store como', 'que aparece en Google Play como'],
  ['listado na App Store como', 'listado no Google Play como'],
  ['App Storeでの名前は', 'Google Playでの名前は'],
  ['from the App Store', 'from Google Play'],
  ['en el App Store', 'en Google Play'],
  ['na App Store', 'no Google Play'],
  ['（App Store）', '（Google Play）'],
  ['The App Store did not complete', 'Google Play did not complete'],
  ['El App Store no completó', 'Google Play no completó'],
  ['A App Store não concluiu', 'O Google Play não concluiu'],
  ['App Storeで購入が完了しませんでした。', 'Google Playで購入が完了しませんでした。'],
  ['App Store', 'Google Play'],

  // --- Cast / screen mirroring ---
  ['AirPlay Screen Mirroring', 'Cast / screen mirroring'],
  ['AirPlay screen mirroring', 'Cast / screen mirroring'],
  ['Duplicar pantalla de AirPlay', 'Cast o duplicar pantalla'],
  ['duplicación de pantalla de AirPlay', 'Cast o duplicación de pantalla'],
  ['duplicación de AirPlay', 'Cast o duplicación de pantalla'],
  ['Espelhamento de Tela do AirPlay', 'Cast ou espelhamento de tela'],
  ['espelhamento de tela do AirPlay', 'Cast ou espelhamento de tela'],
  ['AirPlayの画面ミラーリング', 'キャストまたは画面ミラーリング'],
  ['AirPlay画面ミラーリング', 'キャストまたは画面ミラーリング'],
  ['AirPlay', 'Cast / screen mirroring'],

  // --- Android voice recognition wording ---
  ["Your device's built-in speech recognition processes your voice commands.", "Android's built-in speech recognition processes your voice commands."],
  ['O reconhecimento de fala integrado do seu dispositivo processa seus comandos de voz.', 'O reconhecimento de fala integrado do Android processa seus comandos de voz.'],
  ['El reconocimiento de voz integrado de tu dispositivo procesa tus comandos de voz.', 'El reconocimiento de voz integrado de Android procesa tus comandos de voz.'],
  ['端末内蔵の音声認識が音声コマンドを処理します。', 'Android内蔵の音声認識が音声コマンドを処理します。'],

  // --- Device wording ---
  ['iPhone and iPad', 'Android phone or tablet'],
  ['iPhone or iPad', 'Android phone or tablet'],
  ['iPhone y iPad', 'teléfono o tablet Android'],
  ['iPhone o iPad', 'teléfono o tablet Android'],
  ['iPhone e iPad', 'celular ou tablet Android'],
  ['iPhone ou iPad', 'celular ou tablet Android'],
  ['iPhone／iPad', 'Androidスマートフォン／タブレット'],
  ['iPhoneまたはiPad', 'Androidスマートフォンまたはタブレット'],
  ['iOS Settings', 'Android Settings'],
  ['Configuración de iOS', 'Configuración de Android'],
  ['Ajustes de iOS', 'Ajustes de Android'],
  ['Ajustes do iOS', 'Ajustes do Android'],
  ['iOSの設定', 'Androidの設定'],
  ['the iOS app', 'the Android app'],
  ['la app de iOS', 'la app de Android'],
  ['o app para iOS', 'o app para Android'],
  ['iOSアプリ', 'Androidアプリ'],
  ['StoreKit runs in the iOS app.', 'Google Play Billing runs in the Android app.'],
  ['StoreKit runs in the Android app.', 'Google Play Billing runs in the Android app.'],
];

// Apple as the store/billing party in legal text. Word-bounded so identifiers survive.
const appleWordSwaps = [
  [/Apple’s/g, 'Google’s'],
  [/\bApple\b/g, 'Google'],
];

let rewritten = 0;
const files = [];
await walk(out, async (file) => {
  if (/\.(js|html|css|json)$/.test(file)) files.push(file);
});

for (const file of files) {
  const original = await readFile(file, 'utf8');
  let next = original;
  // Drop the Siri phrase lists in FAQ question 17, keeping the Skip rest explanation.
  if (file.endsWith('.js')) {
    next = next.replace(
      /,\{type:"p",text:"You can also ask Siri\.[\s\S]*?on or in Advantage work too\."\}/,
      '',
    );
  }
  for (const [from, to] of swaps) next = next.split(from).join(to);
  if (file.endsWith('.js')) {
    for (const [from, to] of appleWordSwaps) next = next.replace(from, to);
  }
  if (next !== original) {
    await writeFile(file, next);
    rewritten += 1;
  }
}

// 4. Android CSS + Siri hiding.
const androidCss = [
  '/* Android only (added by scripts/android/build-android.mjs). */',
  '/* Drop the forced floors: 50px top in portrait and 44px sides in phone landscape. */',
  '@media (orientation: portrait) {',
  '  html.ios-white {',
  '    --safe-t: max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px));',
  '    --safe-l: max(env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px));',
  '    --safe-r: max(env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px));',
  '  }',
  '}',
  '@media (orientation: landscape) {',
  '  html.ios-white {',
  '    --safe-t: max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px));',
  '    --safe-l: max(env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px));',
  '    --safe-r: max(env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px));',
  '  }',
  '}',
  'html.android-app {',
  '  --safe-b: max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px));',
  '}',
  '/* Hide the Siri buttons and lines. */',
  '.siri-help,',
  '.siri-help__open,',
  '[data-android-hide-siri] {',
  '  display: none !important;',
  '}',
  '',
].join('\n');

const androidJs = [
  '/* Android only (added by scripts/android/build-android.mjs). Hides Siri-only lines. */',
  '(function () {',
  "  document.documentElement.classList.add('android-app');",
  '  var siri = /Siri/;',
  '  function sweep() {',
  "    var nodes = document.querySelectorAll('.siri-help, li, p');",
  '    for (var i = 0; i < nodes.length; i += 1) {',
  '      var el = nodes[i];',
  "      if (el.classList.contains('siri-help') || siri.test(el.textContent || '')) {",
  "        el.setAttribute('data-android-hide-siri', '');",
  '      }',
  '    }',
  '  }',
  '  var queued = false;',
  '  function schedule() {',
  '    if (queued) return;',
  '    queued = true;',
  '    requestAnimationFrame(function () { queued = false; sweep(); });',
  '  }',
  '  function start() {',
  '    sweep();',
  '    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, characterData: true });',
  '  }',
  "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);",
  '  else start();',
  '})();',
  '',
].join('\n');

await writeFile(path.join(out, 'android-overrides.css'), androidCss);
await writeFile(path.join(out, 'android-overrides.js'), androidJs);
await writeFile(path.join(out, 'android-voice.js'), "/* Android only. Adds window.SpeechRecognition for the website voice commands,\n   backed by the AdvantageVoice plugin (android.speech.SpeechRecognizer). */\n(function () {\n  var cap = window.Capacitor;\n  if (!cap || typeof cap.nativePromise !== 'function' || typeof cap.addListener !== 'function') return;\n  // Always replace Android WebView's non-functional webkitSpeechRecognition stub with our native plugin.\n\n  var nextSession = 1;\n  var instances = {};\n  var listening = null;\n\n  function later(fn) {\n    setTimeout(fn, 0);\n  }\n\n  function AdvantageSpeechRecognition() {\n    this.lang = '';\n    this.continuous = false;\n    this.interimResults = false;\n    this.maxAlternatives = 1;\n    this.onspeechstart = null;\n    this.onresult = null;\n    this.onnomatch = null;\n    this.onerror = null;\n    this.onstart = null;\n    this.onaudiostart = null;\n    this.onsoundstart = null;\n    this.onspeechend = null;\n    this.onsoundend = null;\n    this.onaudioend = null;\n    this.onend = null;\n    this._session = 0;\n    this._started = false;\n    this._ended = true;\n  }\n\n  function fire(rec, name, event) {\n    var handler = rec[name];\n    if (typeof handler !== 'function') return;\n    try {\n      handler.call(rec, event || { type: name.slice(2) });\n    } catch (e) {\n      later(function () { throw e; });\n    }\n  }\n\n  function endSession(rec) {\n    if (rec._ended) return;\n    rec._ended = true;\n    rec._started = false;\n    if (listening === rec) listening = null;\n    delete instances[rec._session];\n    fire(rec, 'onend');\n  }\n\n  AdvantageSpeechRecognition.prototype.start = function () {\n    var rec = this;\n    if (rec._started) {\n      var err = new Error('Failed to execute \\'start\\' on \\'SpeechRecognition\\': recognition has already started.');\n      err.name = 'InvalidStateError';\n      throw err;\n    }\n    if (listening && listening !== rec) {\n      try { listening.abort(); } catch (e) { /* ignore */ }\n    }\n    rec._session = nextSession++;\n    rec._started = true;\n    rec._ended = false;\n    instances[rec._session] = rec;\n    listening = rec;\n    cap.nativePromise('AdvantageVoice', 'start', {\n      session: rec._session,\n      lang: rec.lang || 'en-US',\n      continuous: !!rec.continuous,\n      interimResults: !!rec.interimResults,\n      maxAlternatives: rec.maxAlternatives || 1\n    }).catch(function () {\n      if (rec._ended) return;\n      fire(rec, 'onerror', { type: 'error', error: 'start-failed', message: '' });\n      endSession(rec);\n    });\n  };\n\n  AdvantageSpeechRecognition.prototype.stop = function () {\n    var rec = this;\n    if (!rec._started || rec._ended) return;\n    cap.nativePromise('AdvantageVoice', 'stop', { session: rec._session }).catch(function () {\n      endSession(rec);\n    });\n  };\n\n  AdvantageSpeechRecognition.prototype.abort = function () {\n    var rec = this;\n    if (!rec._started || rec._ended) return;\n    cap.nativePromise('AdvantageVoice', 'abort', { session: rec._session }).catch(function () {\n      endSession(rec);\n    });\n  };\n\n  function target(event) {\n    return event && instances[event.session];\n  }\n\n  function resultEvent(event) {\n    var rows = [];\n    var list = (event && event.results) || [];\n    for (var i = 0; i < list.length; i += 1) {\n      var alts = list[i] || [];\n      var row = { isFinal: event.isFinal !== false, length: alts.length };\n      for (var j = 0; j < alts.length; j += 1) {\n        var alt = alts[j] || {};\n        row[j] = {\n          transcript: typeof alt.transcript === 'string' ? alt.transcript : '',\n          confidence: typeof alt.confidence === 'number' ? alt.confidence : 0\n        };\n      }\n      rows.push(row);\n    }\n    rows.item = function (n) { return rows[n]; };\n    return { type: 'result', resultIndex: 0, results: rows };\n  }\n\n  cap.addListener('AdvantageVoice', 'voiceStart', function (e) {\n    var rec = target(e);\n    if (rec && !rec._ended) fire(rec, 'onstart');\n  });\n  cap.addListener('AdvantageVoice', 'voiceAudioStart', function (e) {\n    var rec = target(e);\n    if (rec && !rec._ended) fire(rec, 'onaudiostart');\n  });\n  cap.addListener('AdvantageVoice', 'voiceSpeechEnd', function (e) {\n    var rec = target(e);\n    if (rec && !rec._ended) fire(rec, 'onspeechend');\n  });\n  cap.addListener('AdvantageVoice', 'voiceResult', function (e) {\n    var rec = target(e);\n    if (rec && !rec._ended) fire(rec, 'onresult', resultEvent(e));\n  });\n  cap.addListener('AdvantageVoice', 'voiceError', function (e) {\n    var rec = target(e);\n    if (rec && !rec._ended) fire(rec, 'onerror', { type: 'error', error: (e && e.error) || 'network', message: '' });\n  });\n  cap.addListener('AdvantageVoice', 'voiceEnd', function (e) {\n    var rec = target(e);\n    if (rec) endSession(rec);\n  });\n\n  window.SpeechRecognition = AdvantageSpeechRecognition;\n  window.webkitSpeechRecognition = AdvantageSpeechRecognition;\n})();\n");
const indexPath = path.join(out, 'index.html');
let index = await readFile(indexPath, 'utf8');
index = index.replace('class="ios-white"', 'class="ios-white android-app"');
index = index.replace('</head>', '    <link rel="stylesheet" href="/android-overrides.css" />\n    <script src="/android-overrides.js" defer><\/script>\n  </head>');
// The voice polyfill is a plain blocking script placed before the app module, so
// window.SpeechRecognition exists before the app checks for it.
index = index.replace('<script type="module"', '<script src="/android-voice.js"><\/script>\n    <script type="module"');
await writeFile(indexPath, index);

// 5. Checks.
/** A match inside a JS identifier (skippedStoreKit, waitingForApple) is code, not screen text. */
function isIdentifier(text, index, word) {
  if (!/^(Apple|StoreKit)$/.test(word)) return false;
  const before = text[index - 1] ?? '';
  const after = text[index + word.length] ?? '';
  return /[A-Za-z0-9_$]/.test(before) || /[A-Za-z0-9_$]/.test(after);
}

const problems = [];
const appleLeft = /AirPlay|App Store|iPhone|iPad|Apple|\biOS\b|StoreKit|apps\.apple\.com|support\.apple\.com|reportaproblem|Family Sharing|AirDrop/;
const forbidden = [/master carlos/i, /gracie/i, /gbellijay/i, /\balpha\b/i, /white edition/i];
await walk(out, async (file) => {
  const rel = path.relative(out, file);
  if (!/\.(js|html|css|json|svg|txt)$/.test(file)) return;
  const text = await readFile(file, 'utf8');
  for (const re of [appleLeft, ...forbidden]) {
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
    for (const m of text.matchAll(new RegExp(re.source, flags))) {
      // Capacitor platform detection legitimately names Apple devices.
      const ctx = text.slice(Math.max(0, m.index - 60), m.index + 80);
      if (/iPad\|iPhone\|iPod/.test(ctx) || /MacIntel/.test(ctx)) continue;
      if (isIdentifier(text, m.index, m[0])) continue;
      problems.push(rel + ': ' + m[0] + ' :: ' + ctx.replace(/\s+/g, ' '));
    }
  }
});
const siriLeft = [];
await walk(out, async (file) => {
  if (!/\.(js|html)$/.test(file)) return;
  const text = await readFile(file, 'utf8');
  const n = (text.match(/Siri/g) || []).length;
  if (n) siriLeft.push(path.relative(out, file) + ': ' + n);
});
if (problems.length) {
  console.error('Android bundle still has Apple or forbidden wording:');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}

// 6. Copy into the Android project, keeping Capacitor's cordova bridge files.
await mkdir(assets, { recursive: true });
for (const entry of await readdir(assets)) {
  if (entry === 'cordova.js' || entry === 'cordova_plugins.js') continue;
  await rm(path.join(assets, entry), { recursive: true, force: true });
}
await cp(out, assets, { recursive: true });
const copied = await stat(path.join(assets, 'index.html')).catch(() => null);
if (!copied) {
  console.error('copy into android assets failed');
  process.exit(1);
}
console.log('Android bundle ready in dist-android (' + rewritten + ' files reworded) and copied to android/app/src/main/assets/public');
if (siriLeft.length) console.log('Siri text left in code (hidden on screen by android-overrides): ' + siriLeft.join(', '));
