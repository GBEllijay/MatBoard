import { useTranslation } from 'react-i18next';
import { LANGUAGE_STORAGE_KEY, showLanguageSwitcher } from '../i18n/config.ts';
import { t } from '../i18n/t.ts';

const OPTIONS = [
  { code: 'en', key: 'settings:languageEnglish' },
  { code: 'pt-BR', key: 'settings:languagePortuguese' },
  { code: 'es-419', key: 'settings:languageSpanish' },
  { code: 'ja', key: 'settings:languageJapanese' },
] as const;

/**
 * White settings language control. Hidden in production until LANGUAGES_ENABLED.
 * ?lang= on the URL shows it for previews (English, pt-BR fallback, or pseudo).
 */
export function LanguageSetting() {
  const { i18n } = useTranslation();
  if (!showLanguageSwitcher()) return null;
  const current = i18n.resolvedLanguage || i18n.language;
  return (
    <fieldset className="language-setting" data-testid="language-setting">
      <legend>{t('settings:language')}</legend>
      <div className="presets presets--split" role="radiogroup" aria-label={t('settings:language')}>
        {OPTIONS.map((option) => (
          <button
            key={option.code}
            type="button"
            role="radio"
            aria-checked={current === option.code}
            className={`preset${current === option.code ? ' preset--on' : ''}`}
            onClick={() => {
              void i18n.changeLanguage(option.code);
              try {
                localStorage.setItem(LANGUAGE_STORAGE_KEY, option.code);
              } catch {
                /* private mode */
              }
            }}
          >
            {t(option.key)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
