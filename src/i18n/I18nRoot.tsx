import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { htmlLang } from './config.ts';
import './index.ts';

/** Re-renders the tree on language change and keeps <html lang> in sync. */
export function I18nRoot({ children }: { children: ReactNode }) {
  const { i18n: bound } = useTranslation();
  useEffect(() => {
    const apply = (lng: string) => {
      if (typeof document === 'undefined') return;
      document.documentElement.lang = htmlLang(lng);
    };
    apply(bound.language || bound.resolvedLanguage || 'en');
    bound.on('languageChanged', apply);
    return () => {
      bound.off('languageChanged', apply);
    };
  }, [bound]);
  return children;
}
