import common from '../locales/en/common.json' with { type: 'json' };
import scoreboard from '../locales/en/scoreboard.json' with { type: 'json' };
import timer from '../locales/en/timer.json' with { type: 'json' };
import brackets from '../locales/en/brackets.json' with { type: 'json' };
import roster from '../locales/en/roster.json' with { type: 'json' };
import settings from '../locales/en/settings.json' with { type: 'json' };
import help from '../locales/en/help.json' with { type: 'json' };
import ios from '../locales/en/ios.json' with { type: 'json' };
import site from '../locales/site-en.json' with { type: 'json' };
import sitePt from '../locales/site-pt-BR.json' with { type: 'json' };
import siteEs from '../locales/site-es-419.json' with { type: 'json' };
import siteEsEs from '../locales/site-es-ES.json' with { type: 'json' };
import siteJa from '../locales/site-ja.json' with { type: 'json' };
import commonPt from '../locales/pt-BR/common.json' with { type: 'json' };
import scoreboardPt from '../locales/pt-BR/scoreboard.json' with { type: 'json' };
import timerPt from '../locales/pt-BR/timer.json' with { type: 'json' };
import bracketsPt from '../locales/pt-BR/brackets.json' with { type: 'json' };
import rosterPt from '../locales/pt-BR/roster.json' with { type: 'json' };
import settingsPt from '../locales/pt-BR/settings.json' with { type: 'json' };
import helpPt from '../locales/pt-BR/help.json' with { type: 'json' };
import iosPt from '../locales/pt-BR/ios.json' with { type: 'json' };
import commonEs from '../locales/es-419/common.json' with { type: 'json' };
import scoreboardEs from '../locales/es-419/scoreboard.json' with { type: 'json' };
import timerEs from '../locales/es-419/timer.json' with { type: 'json' };
import bracketsEs from '../locales/es-419/brackets.json' with { type: 'json' };
import rosterEs from '../locales/es-419/roster.json' with { type: 'json' };
import settingsEs from '../locales/es-419/settings.json' with { type: 'json' };
import helpEs from '../locales/es-419/help.json' with { type: 'json' };
import iosEs from '../locales/es-419/ios.json' with { type: 'json' };
import commonEsEs from '../locales/es-ES/common.json' with { type: 'json' };
import scoreboardEsEs from '../locales/es-ES/scoreboard.json' with { type: 'json' };
import timerEsEs from '../locales/es-ES/timer.json' with { type: 'json' };
import bracketsEsEs from '../locales/es-ES/brackets.json' with { type: 'json' };
import rosterEsEs from '../locales/es-ES/roster.json' with { type: 'json' };
import settingsEsEs from '../locales/es-ES/settings.json' with { type: 'json' };
import helpEsEs from '../locales/es-ES/help.json' with { type: 'json' };
import iosEsEs from '../locales/es-ES/ios.json' with { type: 'json' };
import commonJa from '../locales/ja/common.json' with { type: 'json' };
import scoreboardJa from '../locales/ja/scoreboard.json' with { type: 'json' };
import timerJa from '../locales/ja/timer.json' with { type: 'json' };
import bracketsJa from '../locales/ja/brackets.json' with { type: 'json' };
import rosterJa from '../locales/ja/roster.json' with { type: 'json' };
import settingsJa from '../locales/ja/settings.json' with { type: 'json' };
import helpJa from '../locales/ja/help.json' with { type: 'json' };
import iosJa from '../locales/ja/ios.json' with { type: 'json' };

/** Website catalog. The iOS build resolves this module to catalog.ios.ts. */
export const resources = {
  en: { common, scoreboard, timer, brackets, roster, settings, help, ios, site },
  'pt-BR': {
    common: commonPt,
    scoreboard: scoreboardPt,
    timer: timerPt,
    brackets: bracketsPt,
    roster: rosterPt,
    settings: settingsPt,
    help: helpPt,
    ios: iosPt,
    site: sitePt,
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
    site: siteEs,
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
    site: siteEsEs,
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
    site: siteJa,
  },
} as const;

export const NAMESPACES = ['common', 'scoreboard', 'timer', 'brackets', 'roster', 'settings', 'help', 'ios'] as const;
