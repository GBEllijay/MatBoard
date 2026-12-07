import { useTranslation } from 'react-i18next';
import { LANGUAGE_STORAGE_KEY, showLanguageSwitcher } from '../i18n/config.ts';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild.ts';
import { t } from '../i18n/t.ts';

const OPTIONS = [
  { code: 'en', key: 'settings:languageEnglish' },
  { code: 'pt-BR', key: 'settings:languagePortuguese' },
  { code: 'es-419', key: 'settings:languageSpanish' },
  { code: 'es-ES', key: 'settings:languageSpanishSpain' },
  { code: 'ja', key: 'settings:languageJapanese' },
] as const;

function currentCode(language: string | undefined): string {
  const value = (language || 'en').toLowerCase();
  if (value === 'pt-br' || value.startsWith('pt')) return 'pt-BR';
  if (value === 'es-es' || value.startsWith('es-es')) return 'es-ES';
  if (value.startsWith('es')) return 'es-419';
  if (value.startsWith('ja')) return 'ja';
  if (value === 'pseudo') return 'pseudo';
  return 'en';
}

function remember(code: string) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    /* private mode */
  }
}

function LanguageSelect({ id, className, testId }: { id?: string; className: string; testId: string }) {
  const { i18n } = useTranslation();
  const current = currentCode(i18n.language);
  return (
    <select
      id={id}
      className={className}
      data-testid={testId}
      aria-label={t('settings:language')}
      value={OPTIONS.some((option) => option.code === current) ? current : 'en'}
      onChange={(event) => {
        const code = event.target.value;
        void i18n.changeLanguage(code);
        remember(code);
      }}
    >
      {OPTIONS.map((option) => (
        <option key={option.code} value={option.code}>
          {t(option.key)}
        </option>
      ))}
    </select>
  );
}

/**
 * White settings language control. Hidden until a translation ships.
 * A choice saves an override. The device language applies when nothing is saved.
 * ?lang= shows the control and wins for that visit.
 */
export function LanguageSetting() {
  if (!showLanguageSwitcher()) return null;
  return (
    <label className="language-setting">
      <span>{t('settings:language')}</span>
      <LanguageSelect className="language-setting__select" testId="language-setting" />
    </label>
  );
}

/** Website footer. The iOS bundle keeps language in Settings only. */
export function LanguageFooter() {
  const { i18n } = useTranslation();
  if (readIosWhiteBuild() || !showLanguageSwitcher()) return null;
  const current = currentCode(i18n.language);
  const name = OPTIONS.find((option) => option.code === current);
  return (
    <label className="language-footer">
      <GlobeIcon />
      <span className="language-footer__name">{name ? t(name.key) : t('settings:languageEnglish')}</span>
      <LanguageSelect className="language-footer__select" testId="language-footer" />
    </label>
  );
}

function GlobeIcon() {
  return (
    <svg className="language-footer__globe" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 12h18M5 7.5h14M5 16.5h14" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
