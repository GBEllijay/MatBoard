import { LegalPage } from '../components/LegalPage';
import { WebsitePrivacyBody } from './websiteLegalCopy';

/** Live website Privacy Policy. The same body is shown on every host. */
export function PrivacyPageOnMain() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 16, 2026"
      related={{ to: '/terms', label: 'Terms of Use' }}
    >
      <WebsitePrivacyBody />
    </LegalPage>
  );
}
