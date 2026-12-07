import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { htmlLang } from './config.ts';
import './index.ts';

/** Re-renders the tree on language change and keeps <html lang> in sync. */
export function I18nRoot({ children }: { children: ReactNode }) {
  const { i18n: bound } = useTranslation();
  const [lng, setLng] = useState(bound.language || bound.resolvedLanguage || 'en');
  useEffect(() => {
    const apply = (next: string) => {
      setLng(next);
      if (typeof document === 'undefined') return;
      document.documentElement.lang = htmlLang(next);
    };
    apply(bound.language || bound.resolvedLanguage || 'en');
    bound.on('languageChanged', apply);
    return () => {
      bound.off('languageChanged', apply);
    };
  }, [bound]);
  return (
    <div key={lng} style={{ display: 'contents' }}>
      {children}
    </div>
  );
}
