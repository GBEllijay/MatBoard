import { ANDROID_BUNDLE, IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t } from '../i18n/t.ts';
import { ScoreboardVoiceHelp } from './ScoreboardVoiceHelp';


/**
 * Round-timer how-to. It used to sit on the clock. It lives in Instructions
 * so the digits stay clear. The website lists its voice commands here.
 * The app keeps one line that points at each controller.
 */
export function RoundTimerInstructions() {
  if (IOS_WHITE_BUNDLE) {
    return (
      <section className="instructions__block" aria-label={t('help:roundTimer')}>
        <h3>{t('help:roundTimer')}</h3>
        <h4>{t('help:gestures')}</h4>
        <ul>
          <li>{t('help:tapTheClockToStartOrPause')}</li>
          <li>{t('help:holdTheClockFor3SecondsToReset')}</li>
          <li>{t('help:turnSidewaysToEnlargeTheClock')}</li>
          <li>{t('help:holdTheRoundLineFor3SecondsTo')}</li>
          <li>{t('help:tapAnywhereElseForOptions')}</li>
        </ul>
        <h4>{t('help:skipRest')}</h4>
        <ul>
          <li>{t('help:duringRestSkipRestStartsTheNextWork')}</li>
        </ul>
        {ANDROID_BUNDLE ? (
          <>
            {/* Android uses the website voice commands, with the website wording. */}
            <h4>{t('help:voiceCommands')}</h4>
            <p>{t('help:turnOnVoiceCommandsThenSay')}</p>
            <ul>
              <li>{t('help:advantageStart')}</li>
              <li>{t('help:advantageStop')}</li>
              <li>{t('help:advantagePause')}</li>
              <li>{t('help:advantageResume')}</li>
              <li>{t('help:advantageReset')}</li>
              <li>{t('help:advantageNextRound')}</li>
            </ul>
            <p>{t('help:startAndResumeStartTheClockWhenIt')}</p>
            <ScoreboardVoiceHelp />
          </>
        ) : (
          <p>{t('help:siriPhrasesAreOnEachController')}</p>
        )}
      </section>
    );
  }

  return (
    <section className="instructions__block" aria-label={t('help:roundTimer')}>
      <h3>{t('help:roundTimer')}</h3>
      <h4>{t('help:gestures')}</h4>
      <ul>
        <li>{t('help:tapTheClockToStartOrPause')}</li>
        <li>{t('help:holdTheClockFor3SecondsToReset')}</li>
        <li>{t('help:tapTheRoundLineForFullscreen')}</li>
        <li>{t('help:holdTheRoundLineFor3SecondsTo')}</li>
        <li>{t('help:tapAnywhereElseForOptions')}</li>
      </ul>
      <h4>{t('help:skipRest')}</h4>
      <ul>
        <li>{t('help:duringRestSkipRestStartsTheNextWork')}</li>
      </ul>
      <h4>{t('help:voiceCommands')}</h4>
      <p>{t('help:turnOnVoiceCommandsThenSay')}</p>
      <ul>
        <li>{t('help:advantageStart')}</li>
        <li>{t('help:advantageStop')}</li>
        <li>{t('help:advantagePause')}</li>
        <li>{t('help:advantageResume')}</li>
        <li>{t('help:advantageReset')}</li>
        <li>{t('help:advantageNextRound')}</li>
      </ul>
      <p>
        {t('help:startAndResumeStartTheClockWhenIt')}</p>
      <ScoreboardVoiceHelp />
    </section>
  );
}
