import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { LegalPage } from '../components/LegalPage';
import { WebsiteTermsBody } from './websiteLegalCopy';

/** Live website Terms of Use. The same body is shown on every host. */
export function TermsPageOnMain() {
  const { hash } = useLocation();
  useEffect(() => {
    const id = hash.startsWith('#') ? hash.slice(1) : '';
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <LegalPage
      title="Terms of Use"
      updated="December 8, 2026"
      related={{ to: '/privacy', label: 'Privacy Policy' }}
    >
      <WebsiteTermsBody />
    </LegalPage>
  );
}
