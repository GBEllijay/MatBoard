import { useAudioPrefs, useTrainingSkin, useTrainingState } from '../hooks/useStores';
import { patchAudioPrefs, START_CUE_OPTIONS } from '../lib/audio';
import { EndCueControls } from './EndCueControls';
import { RoundStartOnlyToggle } from './RoundStartOnlyToggle';
import { usePolishedSkinsUnlocked, useWhiteBaseSkins } from '../hooks/usePolishedSkins';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { whiteProductFeaturesOpen } from '../lib/whiteSkinTier';
import { useSuiteOrigin } from '../hooks/useSuiteOrigin';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { RoundEndAlertsToggle } from '../ios/RoundEndAlertsToggle';
import { setTrainingSkin, visibleTrainingSkin } from '../lib/trainingSkin';
import { TimerBackdropOptions } from './TimerBackdropOptions';
import { TimerSkinPicker } from './TimerSkinPicker';
import { FullscreenField } from './FullscreenToggle';
import { VoiceCommandsField } from './VoiceCommandsToggle';
import { TimerSiriHelp } from '../ios/SiriPhraseHelp';
import { WheelPicker } from './WheelPicker';
import { LanguageSetting } from './LanguageSetting.tsx';
import { durationOptions, REST_RANGE, ROUND_COUNT_OPTIONS, ROUND_LENGTH_RANGE } from '../lib/timeWheel';
import { t, tx } from '../i18n/t.ts';
import {

  resetTrainingPeriod,
  resetTrainingSession,
  setBreakMs,
  setEndSound,
  setRounds,
  setStartSound,
  setWarningSound,
  setWorkMs,
} from '../lib/trainingStore';

const WORK_OPTIONS = durationOptions(ROUND_LENGTH_RANGE);
const REST_OPTIONS = durationOptions(REST_RANGE);

/** Round length, break, count, sound, skin, and background & logo. Shared by the display sheet and the Rounds controller. */
export function TrainingOptions({ onReset }: { onReset?: () => void }) {
  const training = useTrainingState();
  const audio = useAudioPrefs();
  /** A locked polished pick shows as Classic, which is what the timer paints. White shows LED Gym Wall Clock. */
  const polishedOpen = usePolishedSkinsUnlocked();
  const whiteBase = useWhiteBaseSkins();
  const whiteProductOpen =
    whiteProductFeaturesOpen(useSuiteOrigin().fromWhite, whiteBase, useWhiteUnlocked()) || readIosWhiteBuild();
  const skin = visibleTrainingSkin(useTrainingSkin(), polishedOpen, whiteBase, whiteProductOpen);
  const picker = polishedOpen || whiteProductOpen;

  return (
    <>
      <LanguageSetting />
      <fieldset>
        <legend>{t('timer:roundLength')}</legend>
        <WheelPicker label={t('timer:roundLength')} value={training.workMs} options={WORK_OPTIONS} onChange={setWorkMs} />
        <button type="button" className="btn btn--ghost training-reset-clock" onClick={() => resetTrainingPeriod()}>
          {t('timer:resetClock')}</button>
      </fieldset>

      <fieldset>
        <legend>{t('timer:break')}</legend>
        <WheelPicker label={t('timer:break')} value={training.breakMs} options={REST_OPTIONS} onChange={setBreakMs} />
      </fieldset>

      <fieldset>
        <legend>{t('timer:roundCount')}</legend>
        <div className="presets presets--split" role="group" aria-label={t('timer:roundMode')}>
          <button
            type="button"
            className={`preset${!training.endless ? ' preset--on' : ''}`}
            onClick={() => setRounds(training.rounds, false)}
          >
            {t('timer:counted')}</button>
          <button
            type="button"
            className={`preset${training.endless ? ' preset--on' : ''}`}
            onClick={() => setRounds(training.rounds, true)}
          >
            {t('timer:endless')}</button>
        </div>
        {!training.endless ? (
          <WheelPicker
            label={t('timer:roundCount')}
            value={training.rounds}
            options={ROUND_COUNT_OPTIONS}
            onChange={(rounds) => setRounds(rounds, false)}
          />
        ) : null}
      </fieldset>

      <fieldset>
        <legend>{t('timer:sound')}</legend>
        <label className="toggle">
          <input
            type="checkbox"
            checked={training.startSound}
            onChange={(e) => setStartSound(e.target.checked)}
          />
          {t('timer:startSound')}</label>
        <div className="cue-preview">
          <p className="cue-preview-label">{t('timer:trainingStartSound')}</p>
          <div className="presets presets--start-cue" role="radiogroup" aria-label={t('timer:trainingStartSound')}>
            {START_CUE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={audio.startCue === option.id}
                className={`preset${audio.startCue === option.id ? ' preset--on' : ''}`}
                onClick={() => patchAudioPrefs({ startCue: option.id })}
              >
                {tx(option.label)}
              </button>
            ))}
          </div>
        </div>
        <RoundStartOnlyToggle />
        <label className="toggle">
          <input
            type="checkbox"
            checked={training.warningSound}
            onChange={(e) => setWarningSound(e.target.checked)}
          />
          {t('timer:10SecondWarning')}</label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={training.endSound}
            onChange={(e) => setEndSound(e.target.checked)}
          />
          {t('timer:trainingEndSound')}</label>
        <EndCueControls label={t('timer:trainingEndCue')} value={audio.endCue} />
        {picker ? <TimerSkinPicker appearance="stack" /> : null}
        {readIosWhiteBuild() ? <RoundEndAlertsToggle /> : null}
        <label className="toggle">
          <input
            type="checkbox"
            checked={audio.muted}
            onChange={(e) => patchAudioPrefs({ muted: e.target.checked })}
          />
          {t('timer:mute')}</label>
        <label className="toggle">
          {t('timer:volume')}<input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={audio.volume}
            onChange={(e) => patchAudioPrefs({ volume: Number(e.target.value), muted: false })}
          />
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={audio.vibrate}
            onChange={(e) => patchAudioPrefs({ vibrate: e.target.checked })}
          />
          {t('timer:vibrate')}</label>
      </fieldset>

      <VoiceCommandsField />
      <TimerSiriHelp />
      <FullscreenField />

      {picker ? null : (
      <fieldset>
        <legend>{t('timer:skin')}</legend>
        {/* Student keeps the Classic / Advantage toggle. The fanned Skins tile is in Sound for White and Media. */}
          <div className="presets presets--split" role="radiogroup" aria-label={t('timer:timerSkin')}>
            <button
              type="button"
              role="radio"
              aria-checked={skin === 'classic'}
              className={`preset${skin === 'classic' ? ' preset--on' : ''}`}
              onClick={() => setTrainingSkin('classic')}
            >
              {t('common:classic')}</button>
            <button
              type="button"
              role="radio"
              aria-checked={skin === 'themed'}
              className={`preset${skin === 'themed' ? ' preset--on' : ''}`}
              onClick={() => setTrainingSkin('themed')}
            >
              {t('common:advantage')}</button>
          </div>
      </fieldset>
      )}

      <TimerBackdropOptions />

      <button
        type="button"
        className="btn"
        onClick={() => {
          resetTrainingSession();
          onReset?.();
        }}
      >
        {t('timer:resetSession')}</button>
    </>
  );
}
