import common from '../locales/ios-en/common.json' with { type: 'json' };
import scoreboard from '../locales/ios-en/scoreboard.json' with { type: 'json' };
import timer from '../locales/ios-en/timer.json' with { type: 'json' };
import brackets from '../locales/ios-en/brackets.json' with { type: 'json' };
import roster from '../locales/ios-en/roster.json' with { type: 'json' };
import settings from '../locales/ios-en/settings.json' with { type: 'json' };
import help from '../locales/ios-en/help.json' with { type: 'json' };
import ios from '../locales/ios-en/ios.json' with { type: 'json' };
import commonPt from '../locales/ios-pt-BR/common.json' with { type: 'json' };
import scoreboardPt from '../locales/ios-pt-BR/scoreboard.json' with { type: 'json' };
import timerPt from '../locales/ios-pt-BR/timer.json' with { type: 'json' };
import bracketsPt from '../locales/ios-pt-BR/brackets.json' with { type: 'json' };
import rosterPt from '../locales/ios-pt-BR/roster.json' with { type: 'json' };
import settingsPt from '../locales/ios-pt-BR/settings.json' with { type: 'json' };
import helpPt from '../locales/ios-pt-BR/help.json' with { type: 'json' };
import iosPt from '../locales/ios-pt-BR/ios.json' with { type: 'json' };
import commonEs from '../locales/ios-es-419/common.json' with { type: 'json' };
import scoreboardEs from '../locales/ios-es-419/scoreboard.json' with { type: 'json' };
import timerEs from '../locales/ios-es-419/timer.json' with { type: 'json' };
import bracketsEs from '../locales/ios-es-419/brackets.json' with { type: 'json' };
import rosterEs from '../locales/ios-es-419/roster.json' with { type: 'json' };
import settingsEs from '../locales/ios-es-419/settings.json' with { type: 'json' };
import helpEs from '../locales/ios-es-419/help.json' with { type: 'json' };
import iosEs from '../locales/ios-es-419/ios.json' with { type: 'json' };
import commonEsEs from '../locales/ios-es-ES/common.json' with { type: 'json' };
import scoreboardEsEs from '../locales/ios-es-ES/scoreboard.json' with { type: 'json' };
import timerEsEs from '../locales/ios-es-ES/timer.json' with { type: 'json' };
import bracketsEsEs from '../locales/ios-es-ES/brackets.json' with { type: 'json' };
import rosterEsEs from '../locales/ios-es-ES/roster.json' with { type: 'json' };
import settingsEsEs from '../locales/ios-es-ES/settings.json' with { type: 'json' };
import helpEsEs from '../locales/ios-es-ES/help.json' with { type: 'json' };
import iosEsEs from '../locales/ios-es-ES/ios.json' with { type: 'json' };
import commonJa from '../locales/ios-ja/common.json' with { type: 'json' };
import scoreboardJa from '../locales/ios-ja/scoreboard.json' with { type: 'json' };
import timerJa from '../locales/ios-ja/timer.json' with { type: 'json' };
import bracketsJa from '../locales/ios-ja/brackets.json' with { type: 'json' };
import rosterJa from '../locales/ios-ja/roster.json' with { type: 'json' };
import settingsJa from '../locales/ios-ja/settings.json' with { type: 'json' };
import helpJa from '../locales/ios-ja/help.json' with { type: 'json' };
import iosJa from '../locales/ios-ja/ios.json' with { type: 'json' };

/**
 * White iOS catalog. Strings that would fail the White-only bundle check
 * (other editions, browser copy) are not in these files.
 * es-419 and ja are empty until those translations exist.
 * es-ES is a sparse override of es-419. Missing keys fall through.
 */
export const resources = {
  en: { common, scoreboard, timer, brackets, roster, settings, help, ios },
  'pt-BR': {
    common: commonPt,
    scoreboard: scoreboardPt,
    timer: timerPt,
    brackets: bracketsPt,
    roster: rosterPt,
    settings: settingsPt,
    help: helpPt,
    ios: iosPt,
  },
  'es-419': {
    common: commonEs,
    scoreboard: scoreboardEs,
    timer: timerEs,
    brackets: bracketsEs,
    roster: rosterEs,
    settings: settingsEs,
    help: helpEs,
    ios: iosEs,
  },
  'es-ES': {
    common: commonEsEs,
    scoreboard: scoreboardEsEs,
    timer: timerEsEs,
    brackets: bracketsEsEs,
    roster: rosterEsEs,
    settings: settingsEsEs,
    help: helpEsEs,
    ios: iosEsEs,
  },
  ja: {
    common: commonJa,
    scoreboard: scoreboardJa,
    timer: timerJa,
    brackets: bracketsJa,
    roster: rosterJa,
    settings: settingsJa,
    help: helpJa,
    ios: iosJa,
  },
} as const;
